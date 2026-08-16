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

  const LogicV2 = await ethers.getContractFactory("LogicV2");
  const proxy = await upgradesApi.upgradeProxy(proxyAddress, LogicV2, { kind: "transparent" });
  await proxy.waitForDeployment();

  console.log("LogicV2    :", await upgradesApi.erc1967.getImplementationAddress(proxyAddress));
  console.log("getVersion :", (await proxy.getVersion()).toString());
  console.log("value still:", (await proxy.value()).toString());
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
