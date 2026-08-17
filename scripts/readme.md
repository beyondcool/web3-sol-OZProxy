# 启动本地Node
```shell
npx hardhat node
```
节点默认地址：http://127.0.0.1:8545/

# 部署可升级代理
即便本地`hardhat.config.ts`中没配置 localhost 网络，hardhat也能失败，因为它内置 localhost 默认配置。
```shell
OZProxy (master)$ npx hardhat run scripts/deploy-proxy.ts --network localhost

Proxy       : 0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
TransLogicV1: 0x5FbDB2315678afecb367f032d93F642f64180aa3
ProxyAdmin  : 0xCafac3dD18aC6c6e92c921884f9E4176737C052c
value       : 42
OZProxy (master)$ 
```

# 升级逻辑合约

```shell
OZProxy (master)$ PROXY_ADDRESS=0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512 \
> npx hardhat run scripts/upgrade-proxy.ts  --network localhost

TransLogicV2    : 0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0
getVersion : 2
value still: 42
bonus      : 7
OZProxy (master)$ 
```

# 改为 UUPS 代理时的改动

UUPS 与 Transparent 的本质区别：
- **Transparent**：升级权限集中在一个独立的 `ProxyAdmin` 合约里（admin 地址存在代理的 ERC-1967 槽位）。
- **UUPS**：没有 ProxyAdmin，升级逻辑在实现合约内部（`UUPSUpgradeable.upgradeToAndCall`），
  能否升级由实现自己的 `_authorizeUpgrade`（通常是 `onlyOwner`）决定。

## 合约改动

`TransLogicV1.sol` 需要继承 `UUPSUpgradeable` 并重写 `_authorizeUpgrade`：

```solidity
import { UUPSUpgradeable } from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";

contract TransLogicV1 is Initializable, OwnableUpgradeable, UUPSUpgradeable {
    // ... 原有代码 ...

    /// @dev 只有 owner 才能升级
    function _authorizeUpgrade(address newImplementation)
        internal
        onlyOwner
        override
    {}
}
```

`TransLogicV2.sol` 继承 V1 后自动带上 `UUPSUpgradeable`，**无需改动**。

## scripts/deploy-proxy.ts 改动

- `kind: "transparent"` → `kind: "uups"`（不再部署 ProxyAdmin，只部署实现 + ERC1967 代理）
- 删除 `ProxyAdmin` 那行日志（UUPS 没有 admin，`getAdminAddress` 返回 `0x0...0`）

```ts
const proxy = await upgradesApi.deployProxy(TransLogicV1, [owner.address, initialValue], { kind: "uups" });
await proxy.waitForDeployment();
const proxyAddress = await proxy.getAddress();

console.log("Proxy       :", proxyAddress);
console.log("TransLogicV1:", await upgradesApi.erc1967.getImplementationAddress(proxyAddress));
// 删除：UUPS 无 ProxyAdmin
// console.log("ProxyAdmin  :", await upgradesApi.erc1967.getAdminAddress(proxyAddress));
```

## scripts/upgrade-proxy.ts 改动

- `kind: "transparent"` → `kind: "uups"`，其余（`call` 打包 `initializeV2`、日志）照旧
- **升级签名者必须是 owner**（UUPS 的 `_authorizeUpgrade` 是 `onlyOwner`）。
  默认签名者 = 第一个账户 = deploy 时的 owner，直接跑即可；若 owner 不是默认账户需显式 connect：

```ts
const [owner] = await ethers.getSigners();
const TransLogicV2 = await ethers.getContractFactory("TransLogicV2").connect(owner);

const proxy = await upgradesApi.upgradeProxy(proxyAddress, TransLogicV2, {
  kind: "uups",
  call: { fn: "initializeV2", args: [7n] },   // 照常打包进 upgradeToAndCall
});
await proxy.waitForDeployment();
```

预期输出（不再有 ProxyAdmin 相关输出）：

```shell
OZProxy (master)$ PROXY_ADDRESS=0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512 \
> npx hardhat run scripts/upgrade-proxy.ts  --network localhost

TransLogicV2    : 0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0
getVersion : 2
value still: 42
bonus      : 7
OZProxy (master)$ 
```
