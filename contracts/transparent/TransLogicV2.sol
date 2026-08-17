// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { TransLogicV1 } from "./TransLogicV1.sol";

contract TransLogicV2 is TransLogicV1 {
    uint256 public bonus;
    
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function setBonus(uint256 newBonus) external onlyOwner {
        bonus = newBonus;
    }

    /// @notice 升级后初始化新增的 bonus 状态。
    /// @dev 代理在部署时已用 initializer 初始化（版本=1），这里必须用 reinitializer(2)，
    ///      否则会 revert InvalidInitialization。纯 reinitializer 不应重新执行父级
    function initializeV2(uint256 initialBonus) public reinitializer(2) {
        bonus = initialBonus;
    }

    function getVersion() public pure override returns (uint256) {
        return 2;
    }
}
