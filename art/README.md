# 打字练习

一个极简的文字打字练习页：从 `art.txt` 读文章清单，逐字比对高亮，实时统计速度、正确率、用时、错误数。纯静态，直接放 GitHub Pages。

## 文件结构

```
index.html          页面
style.css           样式
app.js              逻辑
art.txt             文章清单（每行一条）
arts/               文章正文（.txt）
README.md           本说明
```

## art.txt 格式

每行一条，格式是 `文章名=文章路径`：

```
匆匆=arts/congcong.txt
桃花源记=arts/taohuayuanji.txt
English 练习=arts/english-sample.txt
```

- 路径相对 `index.html` 所在目录，也可以写完整网址（如 `https://example.com/a.txt`）。
- 只支持 `.txt`，请存成 UTF-8 编码，否则中文会乱码。
- 空行、以 `#` 或 `//` 开头的行会被忽略；名字重复时只保留第一条。
- 名字和路径两边都能加引号（`"..."`、`'...'`、`“...”`、`「...」`），路径里有 `=` 时用引号包起来更稳妥。
- 正文里的换行就是练习的分行单位，空行会被跳过，所以每段写一行最舒服。

## 发布到 GitHub Pages

1. 新建仓库，把 `index.html`、`style.css`、`app.js`、`art.txt`、`arts/` 一起提交到仓库根目录。
2. 仓库 `Settings → Pages`，`Source` 选 `Deploy from a branch`，分支选 `main`、目录选 `/ (root)`，保存。
3. 等一两分钟，访问 `https://<用户名>.github.io/<仓库名>/`。

注意：一定要通过这个网址访问，不要直接双击本地 `index.html`（`file://` 下浏览器禁止用 `fetch` 读同目录文件，页面会报「读取 art.txt 失败」）。本地预览用：

```bash
python3 -m http.server 8000
```

然后打开 `http://localhost:8000/`。

## 加文章

1. 把 `.txt` 放进 `arts/`（或任意子目录）。
2. 在 `art.txt` 加一行 `文章名=arts/文件名.txt`。
3. 提交推送，刷新页面即可在下拉框里选到。

## 用法

输入框跟着高亮那一行走，打对了变黑，打错了显示红色块，退格改掉即可；整行完全正确才自动跳下一行。错误次数会全程累计，所以正确率反映的是整篇的稳定性。