// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

interface IConfidentialAsset {
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64);
    function confidentialTransfer(address to, euint64 amount) external returns (euint64);
    function decimals() external view returns (uint8);
}

// Experimental testnet escrow. Only deploy against a reviewed, fixed ERC-7984 token.
import {Reporting} from "./Reporting.sol";

import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

// Isolated testnet escrow. Existing deployments use the archived sources.
contract UnderflowNext is Reporting, ERC721, ReentrancyGuard, ZamaBscConfig {
    struct Stream {
        address sender;
        uint64 start;
        uint64 duration;
        uint64 pausedAt;
        uint64 stoppedAt;
        uint8 flags; // 1 pause, 2 cancellation, 4 transfer
        euint64 funded;
        euint64 paid;
    }
    IConfidentialAsset public immutable asset;
    uint256 public count;
    mapping(uint256=>euint64) public refunded;
    mapping(bytes32=>bool) private consumed;

    function _input(externalEuint64 input, bytes calldata proof) private returns(euint64) {
        bytes32 key=externalEuint64.unwrap(input);
        require(proof.length!=0 && key!=bytes32(0) && !consumed[key]);
        consumed[key]=true;
        return FHE.fromExternal(input,proof);
    }

    mapping(uint256 => Stream) public streams;
    event Opened(uint256 indexed id, address indexed sender, address indexed owner);
    event Settlement(uint256 indexed id, address indexed beneficiary, bool refund, euint64 moved);
    event Schedule(uint256 indexed id, uint64 start, uint64 pausedAt, uint64 stoppedAt);

    constructor(IConfidentialAsset token) ERC721("Underflow Stream", "FLOW") {
        require(block.chainid == 97 || block.chainid == 31337);
        if (block.chainid==97) require(address(token)==0xbD875FBC6048461f703691793049Da082CeF9e78);
        require(token.decimals() == 6);
        asset = token;
    }

    function open(address recipient, uint64 start, uint64 duration, uint8 flags,
                  externalEuint64 input, bytes calldata proof) external nonReentrant returns (uint256 id) {
        require(recipient != address(0) && recipient != msg.sender && recipient != address(this) && recipient != address(asset));
        if (start == 0) start = uint64(block.timestamp);
        require(start >= block.timestamp && duration >= 60 && duration <= 36500 days && start <= block.timestamp+36500 days && start + duration > start && flags <= 7);
        euint64 requested = _input(input,proof);
        FHE.allowTransient(requested, address(asset));
        // The actual encrypted transfer may be zero even when the transaction succeeds.
        euint64 funded = asset.confidentialTransferFrom(msg.sender, address(this), requested);
        id = ++count;
        streams[id] = Stream(msg.sender, start, duration, 0, 0, flags, funded, FHE.asEuint64(0));
        emit Opened(id, msg.sender, recipient);
        _safeMint(recipient, id); // Callbacks run after the funding event. A failed mint reverts both.
    }

    function _share(Stream storage s, address owner) private {
        FHE.allowThis(s.funded);
        FHE.allowThis(s.paid);
        FHE.allow(s.funded, owner);
        FHE.allow(s.paid, owner);
        FHE.allow(s.funded, s.sender);
        FHE.allow(s.paid, s.sender);
    }

    function _update(address to, uint256 id, address auth) internal override returns (address from) {
        Stream storage s = streams[id];
        from = super._update(to, id, auth);
        if (from != address(0)) {
            require(!_reentrancyGuardEntered() && to != address(asset) && to != address(this) && s.flags & 4 != 0 && s.stoppedAt == 0 && _elapsed(s) < s.duration);
        }
        _share(s, to);
    }

    function _elapsed(Stream storage s) private view returns (uint64) {
        uint64 t = s.stoppedAt != 0 ? s.stoppedAt : s.pausedAt != 0 ? s.pausedAt : uint64(block.timestamp);
        if (t <= s.start) return 0;
        return t - s.start > s.duration ? s.duration : t - s.start;
    }

    function _earned(Stream storage s) private returns (euint64) {
        uint64 elapsed = _elapsed(s);
        if (elapsed == s.duration) return s.funded;
        return FHE.asEuint64(FHE.div(FHE.mul(FHE.asEuint128(s.funded), uint128(elapsed)), uint128(s.duration)));
    }

    function pause(uint256 id, bool freeze) external nonReentrant {
        Stream storage s = streams[id];
        require(msg.sender == s.sender && s.flags & 1 != 0 && s.stoppedAt == 0);
        if (freeze) {
            require(s.pausedAt == 0 && block.timestamp >= s.start && _elapsed(s) < s.duration);
            s.pausedAt = uint64(block.timestamp);
        } else {
            require(s.pausedAt != 0);
            s.start += uint64(block.timestamp) - s.pausedAt;
            s.pausedAt = 0;
        }
        emit Schedule(id, s.start, s.pausedAt, 0);
    }

    function cancel(uint256 id) external nonReentrant {
        Stream storage s = streams[id];
        require(msg.sender == s.sender && s.flags & 2 != 0 && s.stoppedAt == 0 && _elapsed(s) < s.duration);
        s.stoppedAt = s.pausedAt == 0 ? uint64(block.timestamp) : s.pausedAt;
        s.pausedAt = 0;
        refunded[id]=FHE.asEuint64(0);
        _returnRemainder(id,s);
        emit Schedule(id, s.start, 0, s.stoppedAt);
    }

    // Only the sender can retry. Track actual transfers, including zero.
    function retryRefund(uint256 id) external nonReentrant {
        Stream storage s=streams[id];
        require(msg.sender==s.sender && s.stoppedAt!=0);
        _returnRemainder(id,s);
    }

    function _returnRemainder(uint256 id,Stream storage s) private {
        euint64 refund=FHE.sub(FHE.sub(s.funded,_earned(s)),refunded[id]);
        FHE.allowTransient(refund, address(asset));
        euint64 moved = asset.confidentialTransfer(msg.sender, refund);
        refunded[id]=FHE.add(refunded[id],moved);
        FHE.allowThis(refunded[id]);
        FHE.allow(refunded[id],s.sender);
        _record(id,msg.sender,true,moved);
        emit Settlement(id, msg.sender, true, moved);
    }

    function _sender(uint256 id) internal view override returns(address){return streams[id].sender;}

    function withdraw(uint256 id) external nonReentrant {
        _withdraw(id,false,euint64.wrap(bytes32(0)));
    }

    function withdrawPartial(uint256 id,externalEuint64 input,bytes calldata proof) external nonReentrant {
        _withdraw(id,true,_input(input,proof));
    }

    function _withdraw(uint256 id,bool limited,euint64 requested) private {
        Stream storage s = streams[id];
        require(ownerOf(id) == msg.sender);
        euint64 due = FHE.sub(_earned(s), s.paid);
        if(limited) due=FHE.min(due,requested);
        FHE.allowTransient(due, address(asset));
        euint64 moved = asset.confidentialTransfer(msg.sender, due);
        s.paid = FHE.add(s.paid, moved);
        _share(s, msg.sender);
        _record(id,msg.sender,false,moved);
        emit Settlement(id, msg.sender, false, moved);
    }
    function tokenURI(uint256 id) public view override returns(string memory) {
        _requireOwned(id);
        Stream storage s=streams[id];
        string memory status=s.stoppedAt!=0?"Cancelled":s.pausedAt!=0?"Paused":
            block.timestamp<s.start?"Scheduled":_elapsed(s)==s.duration?"Completed":"Active";
        string memory name_=string.concat("Underflow #",Strings.toString(id));
        string memory svg=string.concat(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" rx="36" fill="#080e18"/>',
            '<path d="M450 95v95a55 55 0 0 0 110 0V95" fill="none" stroke="#c1ff00" stroke-width="36"/>',
            '<text x="44" y="120" font-size="40" fill="white">',name_,'</text><text x="44" y="270" fill="#c1ff00" font-size="28">',status,'</text></svg>');
        return string.concat("data:application/json;base64,",Base64.encode(bytes(string.concat(
            '{"name":"',name_,'","description":"',status,'","image":"data:image/svg+xml;base64,',Base64.encode(bytes(svg)),'"}'))));
    }
}
