// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title ForensicChainOfCustody
 * @notice Append-only, tamper-evident log of chain-of-custody events for digital evidence.
 *
 * Research prototype. Deployed on a LOCAL development blockchain; it is not a
 * decentralised production network and does not by itself establish legal admissibility.
 *
 * Design:
 *  - Only the admin (deployer) can authorise "recorders" (the application's gateway wallet).
 *  - Only recorders can submit events. The human actor is passed in as an address and stored
 *    alongside msg.sender (the gateway), so both are visible on-chain.
 *  - Events are appended to a per-evidence array. There is NO function to edit or delete them.
 *  - Evidence files are never stored here, only their SHA-256 digests and short metadata.
 */
contract ForensicChainOfCustody {
    enum EventType {
        REGISTERED,          // 0
        TRANSFER_INITIATED,  // 1
        TRANSFER_ACCEPTED,   // 2 (receipt confirmation)
        TRANSFER_REJECTED,   // 3
        EXAMINATION,         // 4
        VERIFICATION,        // 5
        ACCESS,              // 6
        REPORT,              // 7
        DISPOSITION          // 8
    }

    struct CustodyEvent {
        string evidenceId;
        EventType eventType;
        address previousCustodian;
        address newCustodian;
        uint256 timestamp;
        string metadata;       // short description or off-chain reference
        bytes32 evidenceHash;  // SHA-256 digest relevant to the event
        address actor;         // wallet of the person performing the action
        address recorder;      // msg.sender (gateway that submitted the tx)
    }

    address public admin;
    mapping(address => bool) public recorders;
    mapping(bytes32 => CustodyEvent[]) private history;
    mapping(bytes32 => bool) public isRegistered;
    mapping(bytes32 => bytes32) private originalHashOf;
    mapping(bytes32 => address) public currentCustodian;
    uint256 public totalEvents;

    event RecorderUpdated(address indexed recorder, bool allowed);
    event CustodyEventRecorded(
        bytes32 indexed evidenceKey,
        string evidenceId,
        EventType indexed eventType,
        uint256 index,
        address indexed actor,
        uint256 timestamp
    );

    error NotAdmin();
    error NotRecorder();
    error AlreadyRegistered();
    error NotRegistered();
    error EmptyEvidenceId();
    error ZeroHash();
    error InvalidEventType();
    error IndexOutOfRange();

    modifier onlyAdmin() { if (msg.sender != admin) revert NotAdmin(); _; }
    modifier onlyRecorder() { if (!recorders[msg.sender]) revert NotRecorder(); _; }

    constructor() {
        admin = msg.sender;
        recorders[msg.sender] = true;
        emit RecorderUpdated(msg.sender, true);
    }

    // ---------------------------------------------------------------- access control
    function setRecorder(address recorder, bool allowed) external onlyAdmin {
        recorders[recorder] = allowed;
        emit RecorderUpdated(recorder, allowed);
    }

    // ---------------------------------------------------------------- recording functions
    function registerEvidence(
        string calldata evidenceId, bytes32 sha256Hash, address custodian, address actor, string calldata metadata
    ) external onlyRecorder returns (uint256) {
        bytes32 key = _key(evidenceId);
        if (bytes(evidenceId).length == 0) revert EmptyEvidenceId();
        if (sha256Hash == bytes32(0)) revert ZeroHash();
        if (isRegistered[key]) revert AlreadyRegistered();
        isRegistered[key] = true;
        originalHashOf[key] = sha256Hash;
        currentCustodian[key] = custodian;
        return _append(key, evidenceId, EventType.REGISTERED, address(0), custodian, sha256Hash, actor, metadata);
    }

    function initiateTransfer(
        string calldata evidenceId, address from, address to, address actor, string calldata reason
    ) external onlyRecorder returns (uint256) {
        bytes32 key = _requireRegistered(evidenceId);
        return _append(key, evidenceId, EventType.TRANSFER_INITIATED, from, to, bytes32(0), actor, reason);
    }

    /// @notice Accepting a transfer changes the on-chain current custodian.
    function confirmReceipt(
        string calldata evidenceId, address from, address to, address actor, string calldata note
    ) external onlyRecorder returns (uint256) {
        bytes32 key = _requireRegistered(evidenceId);
        currentCustodian[key] = to;
        return _append(key, evidenceId, EventType.TRANSFER_ACCEPTED, from, to, bytes32(0), actor, note);
    }

    function rejectTransfer(
        string calldata evidenceId, address from, address to, address actor, string calldata note
    ) external onlyRecorder returns (uint256) {
        bytes32 key = _requireRegistered(evidenceId);
        return _append(key, evidenceId, EventType.TRANSFER_REJECTED, from, to, bytes32(0), actor, note);
    }

    function recordExamination(
        string calldata evidenceId, address actor, bytes32 reportHash, string calldata metadata
    ) external onlyRecorder returns (uint256) {
        bytes32 key = _requireRegistered(evidenceId);
        address cust = currentCustodian[key];
        return _append(key, evidenceId, EventType.EXAMINATION, cust, cust, reportHash, actor, metadata);
    }

    function recordVerification(
        string calldata evidenceId, address actor, bytes32 observedHash, string calldata metadata
    ) external onlyRecorder returns (uint256) {
        bytes32 key = _requireRegistered(evidenceId);
        address cust = currentCustodian[key];
        return _append(key, evidenceId, EventType.VERIFICATION, cust, cust, observedHash, actor, metadata);
    }

    /// @notice Generic event for ACCESS, REPORT and DISPOSITION. REGISTERED and transfer events
    /// must use their dedicated functions so their invariants cannot be bypassed.
    function recordGenericEvent(
        string calldata evidenceId, EventType eventType, address actor, bytes32 evidenceHash, string calldata metadata
    ) external onlyRecorder returns (uint256) {
        if (eventType != EventType.ACCESS && eventType != EventType.REPORT && eventType != EventType.DISPOSITION)
            revert InvalidEventType();
        bytes32 key = _requireRegistered(evidenceId);
        address cust = currentCustodian[key];
        return _append(key, evidenceId, eventType, cust, cust, evidenceHash, actor, metadata);
    }

    // ---------------------------------------------------------------- read functions
    function getOriginalHash(string calldata evidenceId) external view returns (bytes32) {
        bytes32 key = _key(evidenceId);
        if (!isRegistered[key]) revert NotRegistered();
        return originalHashOf[key];
    }

    function getEventCount(string calldata evidenceId) external view returns (uint256) {
        return history[_key(evidenceId)].length;
    }

    function getEvent(string calldata evidenceId, uint256 index) external view returns (CustodyEvent memory) {
        CustodyEvent[] storage h = history[_key(evidenceId)];
        if (index >= h.length) revert IndexOutOfRange();
        return h[index];
    }

    function getHistory(string calldata evidenceId) external view returns (CustodyEvent[] memory) {
        return history[_key(evidenceId)];
    }

    // ---------------------------------------------------------------- internals
    function _key(string memory evidenceId) private pure returns (bytes32) {
        return keccak256(bytes(evidenceId));
    }

    function _requireRegistered(string calldata evidenceId) private view returns (bytes32 key) {
        key = _key(evidenceId);
        if (!isRegistered[key]) revert NotRegistered();
    }

    function _append(
        bytes32 key, string memory evidenceId, EventType t, address prev, address next,
        bytes32 h, address actor, string memory metadata
    ) private returns (uint256 index) {
        index = history[key].length;
        history[key].push(CustodyEvent(evidenceId, t, prev, next, block.timestamp, metadata, h, actor, msg.sender));
        totalEvents++;
        emit CustodyEventRecorded(key, evidenceId, t, index, actor, block.timestamp);
    }
}
