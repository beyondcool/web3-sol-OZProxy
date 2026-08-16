// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { LogicV1 } from "./LogicV1.sol";

contract LogicV2 is LogicV1 {
    uint256 public bonus;

    event BonusSet(uint256 newBonus);

    function setBonus(uint256 newBonus) external onlyOwner {
        bonus = newBonus;
        emit BonusSet(newBonus);
    }

    function getVersion() public pure override returns (uint256) {
        return 2;
    }
}
