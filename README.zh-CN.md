# Flagproof Delta

[English](README.md) · [离线版](review.html) · [复现实验](REPLAY.md) · [MIT 许可](LICENSE)

**两次检查都发现两条问题，这次改动就安全吗？** 译者可能修好了 `--dryrun`，同时又把另一句里的 `--format` 译成了 `--formato`。总数没变，读者还是会复制到错误的命令。Delta 可以单独找出这次新增的差异。

这是 [Flagproof](https://github.com/zzy33666-source/flagproof) 的独立配套工具。Flagproof 检查 gettext 语言包里的命令行长参数。Delta 对比它生成的两份 JSON 报告，既可以离线查看，也可以在持续集成中检查新问题。

## 不用安装的用法

1. 在 GitHub 打开 [review.html](review.html)，选择 **Download raw file**。用支持 JavaScript 的浏览器打开下载的文件。
2. 点击语言按钮切到中文。示例里有三行记录。点「新增」找到 `--formato`，展开查看原文和译文。
3. 点击基准和当前报告，分别载入两次检查的 JSON。选择第一个文件后，示例内容会自动清空。单份文件最多 16 MiB。
4. 支持按文件名、参数、原文或译文搜索。导出摘要会包含全部记录，省去原文、译文和上下文，仍然包含文件名与参数名。整个过程在本地完成。

| 状态 | 含义 |
| --- | --- |
| 新增 | 当前报告多了一条未匹配的记录，需要复核 |
| 仍存在 | 两份报告都有相同问题，即使换了行号 |
| 已消失 | 基准记录不再出现，修复、措辞改动和跳过检查都有可能导致此结果 |
| 未扫描 | 整个语言包没出现在当前报告中，不能认定问题已经解决 |

## 终端和持续集成

使用 Node.js 20 或更新版本，无需安装依赖。在项目目录运行以下命令。

```sh
node cli.mjs --advisory before.json after.json
node cli.mjs --json --advisory before.json after.json > summary.json
npm run check
```

正式接入时，在新旧代码目录中用相同版本的 Flagproof，以相同相对路径扫描文件。然后用 `node cli.mjs --strict-coverage baseline.json current.json` 比较。英文说明中有[完整命令](README.md#check-a-translation-change-in-ci)。

退出码 0 表示通过，1 表示新增待复核项，2 表示输入异常、漏扫整个语言包或严格模式下检查范围缩小。添加 `--advisory` 只会放行新增问题。严格模式还会检查每个文件里的已检查条目数是否降低，以及跳过的记录是否变多。

匹配时会比较文件名、格式、上下文、复数形式、原文、译文、问题类型和参数集合。行号与记录顺序可以变化，重复记录逐条配对。改了措辞的记录会重新列出。文件改名会被当作一份文件消失、另一份文件新增。两份报告都必须是同一版本生成的完整扫描结果，不能使用导出后的精简摘要或审计汇总。
