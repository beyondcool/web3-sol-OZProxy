# 可升级合约示例（OpenZeppelin Transparent Proxy）设计文档

- **日期**：2026-08-16
- **状态**：已批准（设计评审通过）
- **仓库**：OZProxy（Hardhat 3 + ethers + mocha，ESM）
- **用途**：作为后续开发可升级合约项目的**参照模板**（含合约、部署脚本、升级脚本、生命周期测试、README 指南）

## 背景与目标

用户需要一个可升级合约的"最小但完整"示例：

- 逻辑合约 `LogicV1.sol`、`LogicV2.sol`。
- 采用 OpenZeppelin 的 Transparent Proxy 模式：部署时由 `@openzeppelin/hardhat-upgrades` 插件**自动**部署逻辑合约、`TransparentUpgradeableProxy`、`ProxyAdmin`。
- 本项目代码作为示例，后续新项目直接参照其文件组织、脚本形态与测试方式。

**关键技术前提（已验证）**：项目是 Hardhat 3（`hardhat@^3.13.0`，`plugins: [...]` 注册式、ESM）。`@openzeppelin/hardhat-upgrades@4.1.0` 专为 Hardhat 3 重写，peer 依赖 `hardhat ^3.6.0` / `@nomicfoundation/hardhat-ethers ^4` / `ethers ^6.14` 均已满足。Hardhat 3 下 `upgrades` 是**工厂函数**：`const api = await upgrades(hre, connection)`，需通过 `await hre.network.create()` 获取共享连接。

## 方案选择

| 方案 | 形态 | 结论 |
| --- | --- | --- |
| **方案 1（采用）** | `LogicV2 is LogicV1`（继承），两个部署脚本，一个 TS 生命周期测试 | 与 OpenZeppelin 官方 `Box → BoxV2` 升级示例一一对应，最贴近"官方方式"参照意图 |
| 方案 2 | `LogicV2` 独立、重复声明 `value` 后追加 `bonus` | 存储布局更显式但易错、偏离官方形态，弃用 |
| 方案 3 | 追加 Solidity 单元测试 | TS 生命周期测试已覆盖升级核心，纯逻辑单测增量有限，弃用 |

合约语义经用户确认：**OZ Box 风格**（`value` + `setValue` + `OwnableUpgradeable`；V2 追加 `bonus` + `setBonus`，`getVersion` 1→2）。

## 架构

```
OZProxy/
├── contracts/
│   ├── LogicV1.sol          # V1 实现：value + setValue + getVersion()=1
│   └── LogicV2.sol          # V2 实现：is LogicV1，追加 bonus + setBonus + getVersion()=2
├── scripts/
│   ├── deploy-proxy.ts      # 自动部署 LogicV1 + TransparentUpgradeableProxy + ProxyAdmin
│   └── upgrade-proxy.ts     # 将代理升级到 LogicV2
├── test/
│   └── LogicUpgrade.ts      # 完整升级生命周期 TS 集成测试（mocha + chai）
├── hardhat.config.ts        # 注册 hardhatUpgrades 插件
└── README.md                # 新增"可升级合约示例"章节（参照指南）
```

**部署/升级链**：`deployProxy(LogicV1, [owner])` → 插件校验升级安全性 → 部署 LogicV1 实现 → 部署 `ProxyAdmin` → 部署 `TransparentUpgradeableProxy` → 调用 `initialize(owner)`。升级时 `upgradeProxy(addr, LogicV2)` 复用既有 `ProxyAdmin`，校验 V1→V2 存储布局兼容，仅替换实现地址。

## 组件细节

### 1. 依赖

```bash
npm install -D @openzeppelin/hardhat-upgrades@^4.1.0
npm install @openzeppelin/contracts@^5.6.1 @openzeppelin/contracts-upgradeable@^5.6.1
```

- `@openzeppelin/hardhat-upgrades`：Hardhat 3 插件 + `upgrades(hre, connection)` 工厂 API。
- `@openzeppelin/contracts-upgradeable`：`Initializable`、`OwnableUpgradeable`（v5，Solidity `^0.8.20`，兼容项目 `0.8.28`）。

### 2. `hardhat.config.ts`

```ts
import hardhatUpgrades from "@openzeppelin/hardhat-upgrades";

export default defineConfig({
  plugins: [hardhatToolboxMochaEthersPlugin, hardhatUpgrades],
  // solidity / networks 不变
});
```

插件通过 hook 自动为编译器启用 `storageLayout`/`metadata` 输出，并拦截 `compile`/`build` 写入升级校验缓存；无需手工配置。网络选择：默认本地（edr-simulated），`--network sepolia` 上测试网。

### 3. 合约

**`contracts/LogicV1.sol`**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { Initializable } from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import { OwnableUpgradeable } from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";

contract LogicV1 is Initializable, OwnableUpgradeable {
    uint256 public value;

    event ValueSet(uint256 newValue);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    // NOTE: `public` (not `external`) — upgrades-core error-001 does not recognize
    // `external` parent initializers, which would break the V2 upgrade validation.
    function initialize(address initialOwner) public initializer {
        __Ownable_init(initialOwner);
    }

    function setValue(uint256 newValue) external onlyOwner {
        value = newValue;
        emit ValueSet(newValue);
    }

    function getVersion() public pure virtual returns (uint256) {
        return 1;
    }
}
```

要点：
- 继承 `Initializable` + `OwnableUpgradeable`；构造函数 `_disableInitializers()` 防实现合约被直接初始化。
- OZ v5 的 `__Ownable_init(address initialOwner)` 直接接收初始 owner。
- `initialize` 用 `public`（非 `external`）声明，带 `initializer` 修饰符：upgrades-core 校验 V2 升级时不识别 `external` 的父 initializer（error-001 "Missing initializer"），`public` 是 OZ v5 规范写法，ABI 一致。
- OZ v5 基类状态走 ERC-7201 命名空间槽（高位 keccak 槽），本合约自有存储 `value` 物理位于 slot 0（非"排在 OZ 槽之后"），V2 追加 `bonus` 于 slot 1。

**`contracts/LogicV2.sol`**

```solidity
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
```

要点：`bonus` 追加在 V1 既有存储布局末尾，满足"仅追加存储槽"的升级约束，插件校验将放行。

### 4. 部署脚本（Hardhat 3 形态）

**`scripts/deploy-proxy.ts`** — 部署 V1 并打印三个地址：

```ts
import hre from "hardhat";
import { upgrades } from "@openzeppelin/hardhat-upgrades";

async function main() {
  const connection = await hre.network.create();
  const { ethers } = connection;
  const api = await upgrades(hre, connection);

  const [owner] = await ethers.getSigners();
  const LogicV1 = await ethers.getContractFactory("LogicV1");

  const proxy = await api.deployProxy(LogicV1, [owner.address], { kind: "transparent" });
  await proxy.waitForDeployment();
  const proxyAddress = await proxy.getAddress();

  console.log("Proxy      :", proxyAddress);
  console.log("LogicV1    :", await api.erc1967.getImplementationAddress(proxyAddress));
  console.log("ProxyAdmin :", await api.erc1967.getAdminAddress(proxyAddress));

  await proxy.setValue(42n);
  console.log("value =", await proxy.value());
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
```

**`scripts/upgrade-proxy.ts`** — 升级到 V2 并校验状态保留：

```ts
import hre from "hardhat";
import { upgrades } from "@openzeppelin/hardhat-upgrades";

async function main() {
  const proxyAddress = process.env.PROXY_ADDRESS;
  if (!proxyAddress) throw new Error("set PROXY_ADDRESS env var");

  const connection = await hre.network.create();
  const { ethers } = connection;
  const api = await upgrades(hre, connection);

  const LogicV2 = await ethers.getContractFactory("LogicV2");
  const proxy = await api.upgradeProxy(proxyAddress, LogicV2, { kind: "transparent" });
  await proxy.waitForDeployment();

  console.log("LogicV2    :", await api.erc1967.getImplementationAddress(proxyAddress));
  console.log("getVersion =", await proxy.getVersion());
  console.log("value still =", await proxy.value());   // 升级前写入的 42 必须保留
}
```

### 5. 测试（`test/LogicUpgrade.ts`）

mocha + chai，文件顶部 `const { ethers, networkHelpers } = await network.create()` 形态；升级相关用 `api = await upgrades(hre, connection)`（连接共享，见 hardhat 技能）。用例：

1. **部署**：`deployProxy(LogicV1, [owner])` → `getVersion()==1`，`value==0`。
2. **权限**：非 owner 调 `setValue` revert（`OwnableUnauthorizedAccount`）；owner 成功。
3. **升级**：`upgradeProxy(addr, LogicV2)` → `getVersion()==2`，**`value` 保留为升级前写入值**。
4. **新功能**：`setBonus(7)` → `bonus==7`；非 owner 调 `setBonus` revert。
5. **地址变化**：`erc1967.getImplementationAddress(addr)` 升级前后不同。

### 6. README 章节

在 README 新增"可升级合约示例（OZ Transparent Proxy）"章节，包含：文件布局、运行命令（测试 / 本地部署 / 升级 / 上 Sepolia）、HH3 特有的 `upgrades(hre, connection)` 工厂 API 说明、ProxyAdmin 自动部署机制说明、以及"新项目如何照抄此模板"的指引。

## 数据流

1. 部署：owner → `deployProxy` → 插件校验 → 部署实现 + ProxyAdmin + 代理 → `initialize(owner)`。
2. 调用：外部 → 代理 `delegatecall` → 当前实现；`onlyOwner` 由 `OwnableUpgradeable` 在实现侧校验。
3. 升级：owner（ProxyAdmin）→ `upgradeProxy` → 插件校验 V1→V2 → 改代理 `implementation` 槽 → 后续调用走 V2。
4. 状态：`value` 存于代理的存储（ERC1967 布局），升级后原样保留；V2 新增 `bonus` 槽。

## 错误处理

- 非 owner 调 `setValue`/`setBonus` → `OwnableUnauthorizedAccount`（合约层）。
- `initialize` 重复调用 → `InvalidInitialization`（`initializer` 修饰符）。
- 升级校验失败（存储布局不兼容）→ 插件在交易前抛错，不上链。
- `upgrade-proxy.ts` 缺 `PROXY_ADDRESS` → 脚本直接报错退出。
- 脚本顶层 `main().catch(...)` 兜底，失败置 `process.exitCode = 1`。

## 测试策略

- 单文件 TS 集成测试覆盖完整生命周期（部署→升级→状态保留→新功能→权限），是"参照模板"的核心测试。
- 不新增 Solidity 单元测试（生命周期测试已覆盖，避免重复）。
- 运行：`npx hardhat test mocha`（或 `npx hardhat test`）。

## 验证清单

1. `npx hardhat build` 成功（插件拦截 compile，写入升级校验缓存）。
2. `npx tsc --noEmit` 通过（TypeChain 类型 + 脚本类型）。
3. `npx hardhat test mocha` 全绿。
4. 实际运行 `deploy-proxy.ts`（本地网络）：打印 Proxy / LogicV1 / ProxyAdmin 三地址，`value=42`。
5. 实际运行 `upgrade-proxy.ts`（`PROXY_ADDRESS` 指向上面输出）：`getVersion()=2`，`value` 保留 42。
6. 检查 `npm i` 后 `package.json` 依赖分类正确（upgrades 插件入 devDependencies，contracts 入 dependencies）。

## 非目标（Non-goals）

- 不涉及 UUPS / Beacon 模式（仅 Transparent Proxy）。
- 不涉及 Ignition 部署升级代理（用户明确要求用 upgrades 插件脚本）。
- 不上真实测试网部署（提供 `--network sepolia` 命令，实际部署由用户执行）。
- 不做合约验证（verify）配置；若后续需要，`@nomicfoundation/hardhat-verify` 已随 toolbox 安装，插件会自动加载 `verifyProxy`。

## 后续参照

新项目照此模板：复制 `LogicV1/V2` 合约、`deploy-proxy.ts` / `upgrade-proxy.ts`、`LogicUpgrade.ts`，改合约名与 `initialize` 参数即可；依赖与 `hardhat.config.ts` 注册方式原样搬用。详见 README 章节。
