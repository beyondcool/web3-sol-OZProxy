import hre from "hardhat";
import { upgrades } from "@openzeppelin/hardhat-upgrades";

async function main() {
  const connection = await hre.network.create();
  const { ethers } = connection;
  const upgradesApi = await upgrades(hre, connection);

  const [owner] = await ethers.getSigners();

  // 部署 TransLogicV1 逻辑合约（会自动部署一个 ProxyAdmin 合约，管理代理的升级）
  const TransLogicV1 = await ethers.getContractFactory("TransLogicV1");
  const initialValue = 42n;
  const proxy = await upgradesApi.deployProxy(TransLogicV1, [owner.address, initialValue], { kind: "transparent" });
  await proxy.waitForDeployment();
  const proxyAddress = await proxy.getAddress();

  console.log("Proxy       :", proxyAddress);
  console.log("TransLogicV1:", await upgradesApi.erc1967.getImplementationAddress(proxyAddress));
  console.log("ProxyAdmin  :", await upgradesApi.erc1967.getAdminAddress(proxyAddress));

  console.log("value       :", (await proxy.value()).toString());
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
