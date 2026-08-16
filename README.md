# Sample Hardhat 3 Project (`mocha` and `ethers`)

This project showcases a Hardhat 3 project using `mocha` for tests and the `ethers` library for Ethereum interactions.

To learn more about Hardhat 3, please visit the [Getting Started guide](https://hardhat.org/docs/getting-started#getting-started-with-hardhat-3). To share your feedback, join our [Hardhat 3](https://hardhat.org/hardhat3-telegram-group) Telegram group or [open an issue](https://github.com/NomicFoundation/hardhat/issues/new) in our GitHub issue tracker.

## Project Overview

This example project includes:

- A simple Hardhat configuration file.
- Foundry-compatible Solidity unit tests.
- TypeScript integration tests using `mocha` and ethers.js
- Examples demonstrating how to connect to different types of networks, including locally simulating OP mainnet.

## Usage

### Running Tests

To run all the tests in the project, execute the following command:

```shell
npx hardhat test
```

You can also selectively run the Solidity or `mocha` tests:

```shell
npx hardhat test solidity
npx hardhat test mocha
```

### Make a deployment to Sepolia

This project includes an example Ignition module to deploy the contract. You can deploy this module to a locally simulated chain or to Sepolia.

To run the deployment to a local chain:

```shell
npx hardhat ignition deploy ignition/modules/Counter.ts
```

To run the deployment to Sepolia, you need an account with funds to send the transaction. The provided Hardhat configuration includes a Configuration Variable called `SEPOLIA_PRIVATE_KEY`, which you can use to set the private key of the account you want to use.

You can set the `SEPOLIA_PRIVATE_KEY` variable using the `hardhat-keystore` plugin or by setting it as an environment variable.

To set the `SEPOLIA_PRIVATE_KEY` config variable using `hardhat-keystore`:

```shell
npx hardhat keystore set SEPOLIA_PRIVATE_KEY
```

After setting the variable, you can run the deployment with the Sepolia network:

```shell
npx hardhat ignition deploy --network sepolia ignition/modules/Counter.ts
```

## 可升级合约示例（OpenZeppelin Transparent Proxy）

本目录是一个可升级合约的参照模板：逻辑合约 `LogicV1` / `LogicV2`，通过 `@openzeppelin/hardhat-upgrades` 自动部署逻辑实现、`TransparentUpgradeableProxy` 与 `ProxyAdmin`。新项目可直接照抄本模板。

### 文件布局
- `contracts/LogicV1.sol`、`contracts/LogicV2.sol` — 可升级逻辑合约（V2 继承 V1，仅追加存储槽）
- `scripts/deploy-proxy.ts` — 部署 V1 代理（自动部署实现 + ProxyAdmin）
- `scripts/upgrade-proxy.ts` — 将代理升级到 V2
- `test/LogicUpgrade.ts` — 部署→升级→状态保留→新功能 的完整生命周期测试

### 运行

```bash
# 测试（完整升级生命周期）
npx hardhat test mocha

# 本地持久链：起一个 node，再依次跑 deploy / upgrade（两条命令共享链状态）
npx hardhat node                                          # 终端 1，保持运行
npx hardhat run scripts/deploy-proxy.ts --network localhost      # 终端 2，记下 Proxy 地址
PROXY_ADDRESS=<proxy地址> npx hardhat run scripts/upgrade-proxy.ts --network localhost

# 上测试网（需配置 SEPOLIA_RPC_URL / SEPOLIA_PRIVATE_KEY）
npx hardhat run scripts/deploy-proxy.ts --network sepolia
PROXY_ADDRESS=<proxy地址> npx hardhat run scripts/upgrade-proxy.ts --network sepolia
```

> 配置变量 `SEPOLIA_RPC_URL` / `SEPOLIA_PRIVATE_KEY` 的设置方式见上文「Make a deployment to Sepolia」一节：可通过 `npx hardhat keystore set SEPOLIA_PRIVATE_KEY` 交互式写入，或以环境变量方式提供。

### Hardhat 3 下的关键 API

与 Hardhat 2（`const { upgrades } = require("hardhat")`）不同，Hardhat 3 中 `upgrades` 是**工厂函数**：

```ts
import hre from "hardhat";
import { upgrades } from "@openzeppelin/hardhat-upgrades";

const connection = await hre.network.create();   // 只建一次，全程共享
const api = await upgrades(hre, connection);

const proxy = await api.deployProxy(LogicV1, [owner], { kind: "transparent" });
const impl  = await api.erc1967.getImplementationAddress(await proxy.getAddress());
const admin = await api.erc1967.getAdminAddress(await proxy.getAddress());
```

`deployProxy` 会自动：校验合约升级安全性 → 部署逻辑实现 → 部署 `ProxyAdmin` → 部署 `TransparentUpgradeableProxy` → 调用 `initialize(...)`。`upgradeProxy` 复用既有 `ProxyAdmin`，仅替换实现地址，并校验新旧存储布局兼容。

> **生产环境注意**：`deployProxy` 自动部署的 `ProxyAdmin` 默认归部署者所有。生产环境应通过 `admin.transferProxyAdminOwnership` 将 ProxyAdmin 所有权转交给多签/时间锁，避免单一私钥掌控升级权。

### 新项目如何照抄
1. 安装依赖并注册插件（见 `hardhat.config.ts`）。
2. 复制 `LogicV1/V2`，按业务改名并调整 `initialize` 参数（注意：新版本只允许在末尾追加存储槽）。
3. 复制两个脚本与生命周期测试，替换合约名。
4. 新增版本时继续 `is LogicV1` 继承并追加存储槽。
