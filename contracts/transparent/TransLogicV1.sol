// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { Initializable } from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import { OwnableUpgradeable } from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";

contract TransLogicV1 is Initializable, OwnableUpgradeable {
    uint256 public value;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address initialOwner, uint256 initialValue) public initializer {
        __LogicV1_init(initialOwner, initialValue);
    }
    
    function __LogicV1_init(address initialOwner, uint256 initialValue) internal onlyInitializing {
        __Ownable_init(initialOwner);
        __LogicV1_init_unchained(initialValue);
    }

    function __LogicV1_init_unchained(uint256 initialValue) internal onlyInitializing {
        value = initialValue;
    }

    function setValue(uint256 newValue) external onlyOwner {
        value = newValue;
    }

    function getVersion() public pure virtual returns (uint256) {
        return 1;
    }
}
