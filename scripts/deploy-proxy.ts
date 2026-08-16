import hre from "hardhat";
import { upgrades } from "@openzeppelin/hardhat-upgrades";

async function main() {
  const connection = await hre.network.create();
  const { ethers } = connection;
  const upgradesApi = await upgrades(hre, connection);

  const [owner] = await ethers.getSigners();
  const LogicV1 = await ethers.getContractFactory("LogicV1");

  const proxy = await upgradesApi.deployProxy(LogicV1, [owner.address], { kind: "transparent" });
  await proxy.waitForDeployment();
  const proxyAddress = await proxy.getAddress();

  console.log("Proxy      :", proxyAddress);
  console.log("LogicV1    :", await upgradesApi.erc1967.getImplementationAddress(proxyAddress));
  console.log("ProxyAdmin :", await upgradesApi.erc1967.getAdminAddress(proxyAddress));

  await proxy.setValue(42n);
  console.log("value      :", (await proxy.value()).toString());
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
