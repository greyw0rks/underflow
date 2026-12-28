// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;
// Anvil only. Plain integers for deterministic transfer-failure tests.
// This fixture does not implement privacy or represent the real FHE runtime.
type euint64 is bytes32;
type externalEuint64 is bytes32;
library FHE {
    function asEuint64(uint256 v) internal pure returns(euint64){require(v<=type(uint64).max);return euint64.wrap(bytes32(v));}
    function asEuint128(euint64 v) internal pure returns(uint256){return val(v);}
    function val(euint64 v) internal pure returns(uint256){return uint256(euint64.unwrap(v));}
    function fromExternal(externalEuint64 v,bytes calldata) internal pure returns(euint64){return asEuint64(uint64(uint256(externalEuint64.unwrap(v))));}
    function add(euint64 a,euint64 b) internal pure returns(euint64){return asEuint64(val(a)+val(b));}
    function add(euint64 a,uint64 b) internal pure returns(euint64){return asEuint64(val(a)+b);}
    function sub(euint64 a,euint64 b) internal pure returns(euint64){return asEuint64(val(a)-val(b));}
    function min(euint64 a,euint64 b) internal pure returns(euint64){return val(a)<val(b)?a:b;}
    function mul(uint256 a,uint128 b) internal pure returns(uint256){return a*b;}
    function div(uint256 a,uint128 b) internal pure returns(uint256){return a/b;}
    function allowThis(euint64) internal pure {}
    function allow(euint64,address) internal pure {}
    function allowTransient(euint64,address) internal pure {}
    function delegateUserDecryption(address,address,uint64) internal pure {}
    function revokeUserDecryptionDelegation(address,address) internal pure {}
}
