import hre from "hardhat";
import { upgrades } from "@openzeppelin/hardhat-upgrades";

async function main() {
  const proxyAddress = process.env.PROXY_ADDRESS;
  if (!proxyAddress) {
    throw new Error("Missing PROXY_ADDRESS env var (address of the deployed TransparentUpgradeableProxy)");
  }

  const connection = await hre.network.create();
  const { ethers } = connection;
  const upgradesApi = await upgrades(hre, connection);

  const TransLogicV2 = await ethers.getContractFactory("TransLogicV2");
  const proxy = await upgradesApi.upgradeProxy(proxyAddress, TransLogicV2, {
    kind: "transparent", 
    call: { fn: "initializeV2", args: [7n] },   // ↑ 升级的同时调用 initializeV2
  });
  await proxy.waitForDeployment();

  // 升级后通过 reinitializer(2) 初始化 V2 新增的 bonus 状态
  // await proxy.initializeV2(7n);

  console.log("TransLogicV2    :", await upgradesApi.erc1967.getImplementationAddress(proxyAddress));
  console.log("getVersion :", (await proxy.getVersion()).toString());
  console.log("value still:", (await proxy.value()).toString());
  console.log("bonus      :", (await proxy.bonus()).toString());
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
