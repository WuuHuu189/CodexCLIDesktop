import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const metadata = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const version = metadata.version;
const releaseDirectory = path.join(root, "release");
const installerName = `Codex-CLI-Desktop-${version}-x64-Setup.exe`;
const installerPath = path.join(releaseDirectory, installerName);
if (!existsSync(installerPath)) {
  throw new Error(`未找到 ${installerName}，请先执行 npm run dist。`);
}

async function findFile(directory, fileName) {
  if (!existsSync(directory)) {
    return null;
  }
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const child = path.join(directory, entry.name);
    if (entry.isFile() && entry.name === fileName) {
      return child;
    }
    if (entry.isDirectory()) {
      const nested = await findFile(child, fileName);
      if (nested) {
        return nested;
      }
    }
  }
  return null;
}

const shareRoot = path.join(releaseDirectory, "share");
const bundleName = `Codex-CLI-Desktop-${version}-Share`;
const stagingDirectory = path.join(shareRoot, bundleName);
const zipPath = path.join(releaseDirectory, `${bundleName}.zip`);
const resolvedShareRoot = path.resolve(shareRoot);
const resolvedStaging = path.resolve(stagingDirectory);
if (!resolvedStaging.startsWith(resolvedShareRoot + path.sep)) {
  throw new Error("分享包临时目录不在 release/share 内。");
}
await rm(resolvedStaging, { recursive: true, force: true });
await rm(zipPath, { force: true });
await mkdir(resolvedStaging, { recursive: true });
await copyFile(installerPath, path.join(resolvedStaging, installerName));
const userGuidePath = path.join(root, "使用指南.md");
if (existsSync(userGuidePath)) {
  await copyFile(userGuidePath, path.join(resolvedStaging, "使用指南.md"));
}

const sharingReadme = `Codex CLI Desktop ${version} · Windows 分享版
==============================================

这个压缩包包含应用安装器、完整《使用指南.md》和本说明，不包含任何人的 Codex 登录凭据、配置、会话、项目文件、背景图或置顶数据。

一、朋友需要准备什么
--------------------
1. Windows 10/11 x64。
2. 官方 Codex CLI（本应用不是替代 Agent，而是官方 Codex CLI 的图形客户端）。
   - 如果朋友已经在用 Codex CLI：无需重新安装或迁移数据。
   - 如果尚未安装：先安装 Node.js 22 或更高版本，然后在终端执行：
       npm install -g @openai/codex
       codex login
     也可以使用官方 Codex 桌面应用自带的 CLI；应用会自动查找。

二、如何安装
------------
1. 双击 ${installerName}。
2. 选择安装目录并完成安装。
3. 首次启动时，应用会自动寻找本机官方 Codex CLI，并复用原有登录、配置与会话。

当前安装器未购买商业代码签名证书。如果 Windows SmartScreen 提示“Windows 已保护你的电脑”，
请点击“更多信息”后核对文件来源，再选择“仍要运行”。正式公开分发建议后续配置代码签名证书。

三、如何发送给朋友
------------------
- 聊天软件支持大文件时，可直接发送 release 目录中的分享 ZIP。
- 文件较大时，推荐上传到 OneDrive、Google Drive、百度网盘、阿里云盘等，再把链接发给朋友。
- 不建议直接发送整个项目源码目录；朋友只需要本分享包或单独的安装器。

四、常见问题
------------
- 应用提示找不到 Codex CLI：
  确认已执行 npm install -g @openai/codex；或在启动前设置环境变量 CODEX_BIN 指向 codex.exe。
- 同一会话提示正在另一个 Codex 客户端中运行：
  官方 Codex 使用独占 writer lock。请先关闭占用该会话的终端/窗口，或在本应用新建会话。
- 换电脑后没有原来的会话：
  会话保存在各自的 CODEX_HOME 中，不会随分享包含；需要迁移时请使用 Codex 官方方式。

版本：${version}
生成时间：${new Date().toISOString()}
`;
await writeFile(path.join(resolvedStaging, "README-分享版.txt"), sharingReadme, "utf8");

const sevenZip = await findFile(
  path.join(root, ".electron-builder-cache"),
  "7za.exe",
);
if (!sevenZip) {
  throw new Error("未找到打包用的 7za.exe，请先执行 npm run dist。");
}
const result = spawnSync(sevenZip, ["a", "-tzip", "-mx=1", zipPath, "."], {
  cwd: resolvedStaging,
  stdio: "inherit",
  windowsHide: true,
});
if (result.status !== 0) {
  throw new Error(`创建分享 ZIP 失败，退出码 ${result.status ?? "unknown"}。`);
}
process.stdout.write(`\n分享包已生成：${zipPath}\n`);
