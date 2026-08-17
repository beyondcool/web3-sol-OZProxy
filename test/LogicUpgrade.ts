import { expect } from "chai";
import hre from "hardhat";
import { network } from "hardhat";
import { upgrades } from "@openzeppelin/hardhat-upgrades";

// One connection for the whole file, shared by ethers and the upgrades API.
const connection = await network.create();
const { ethers } = connection;
const upgradesApi = await upgrades(hre, connection);

describe("LogicV1 -> LogicV2 upgradeable example", function () {
  it("deploys LogicV1 through a transparent proxy and initializes", async function () {
    const [owner] = await ethers.getSigners();
    const TransLogicV1 = await ethers.getContractFactory("TransLogicV1");

    const proxy = await upgradesApi.deployProxy(TransLogicV1, [owner.address, 123n], { kind: "transparent" });
    await proxy.waitForDeployment();

    expect(await proxy.getVersion()).to.equal(1n);
    expect(await proxy.value()).to.equal(123n);
    expect(await proxy.owner()).to.equal(owner.address);
  });

  it("restricts setValue to the owner", async function () {
    const [owner, alice] = await ethers.getSigners();
    const TransLogicV1 = await ethers.getContractFactory("TransLogicV1");

    const proxy = await upgradesApi.deployProxy(TransLogicV1, [owner.address, 123n], { kind: "transparent" });
    await proxy.waitForDeployment();

    await expect(proxy.connect(alice).setValue(10n))
      .to.be.revertedWithCustomError(proxy, "OwnableUnauthorizedAccount")
      .withArgs(alice.address);

    await proxy.setValue(42n);
    expect(await proxy.value()).to.equal(42n);
  });

  it("upgrades to LogicV2, preserving storage and adding new features", async function () {
    const [owner, alice] = await ethers.getSigners();
    const TransLogicV1 = await ethers.getContractFactory("TransLogicV1");
    const TransLogicV2 = await ethers.getContractFactory("TransLogicV2");

    const proxy = await upgradesApi.deployProxy(TransLogicV1, [owner.address, 123n], { kind: "transparent" });
    await proxy.waitForDeployment();
    const proxyAddress = await proxy.getAddress();

    await proxy.setValue(42n);
    const implBefore = await upgradesApi.erc1967.getImplementationAddress(proxyAddress);

    const upgraded = await upgradesApi.upgradeProxy(proxyAddress, TransLogicV2, { kind: "transparent" });
    await upgraded.waitForDeployment();

    expect(await upgraded.getVersion()).to.equal(2n);
    expect(await upgraded.value()).to.equal(42n); // state survives the upgrade

    // 升级后通过 reinitializer(2) 初始化新增的 bonus，而不是 setBonus
    await upgraded.initializeV2(7n);
    expect(await upgraded.bonus()).to.equal(7n);

    // reinitializer 也只能执行一次，重复调用会 revert InvalidInitialization
    await expect(upgraded.initializeV2(8n))
      .to.be.revertedWithCustomError(upgraded, "InvalidInitialization");

    await expect(upgraded.connect(alice).setBonus(1n))
      .to.be.revertedWithCustomError(upgraded, "OwnableUnauthorizedAccount")
      .withArgs(alice.address);

    const implAfter = await upgradesApi.erc1967.getImplementationAddress(proxyAddress);
    expect(implAfter).not.to.equal(implBefore);

    expect(await upgraded.owner()).to.equal(owner.address);
  });
});
