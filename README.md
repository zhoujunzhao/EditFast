# EditFast

弄个记事本玩玩

## 介绍
就是一个记事本，简简单单，没啥功能。  

就是想打造一个符合个人使用习惯的一个记事本工具。

专为程序员开发。

坚持绿色，一个可执行文件走天下。  

## 开发
### 初始化
`bun install`   

### 开发测试运行
`bun run tauri dev` 

`bun dev`  仅仅开发调试前端  


### 为所有平台打包
`bun run tauri build`

### 只为 Windows 打包，且不生成安装包
`bun run build-win`

### 修改版本号
`bun run version *.*.*`

*.*.* 支持以下格式：
0.1.5 直接指定精确版本号为 0.1.5
0.1.* 保持前两阶，当前第三阶 +1（如 0.1.3 -> 0.1.4）
0.*.0 或 0.*.* 保持第一阶，当前第二阶 +1 且第三阶置 0（如 0.1.3 -> 0.2.0）

### 修改版本号并且进行 Windows 打包
`bun run build-ver-win --version 0.1.*`  
或  
`bun run build-ver-win -v 0.1.*`  
或  
`bun run build-ver-win 0.1.*`  

`*.*.*` 样式参考修改版本号

### 一键发版  
`bun run release 0.1.*`  

注意，使用本命令之前，必须已经提交过修改的功能代码。  



## bun使用  
• bun install：安装 package.json 中的所有依赖。  
• bun add <package>：添加一个生产依赖包。  
• bun add -d <package>：添加一个开发依赖包。  
• bun remove <package>：卸载并移除指定的依赖包。  
• bun update：更新项目中的依赖包。  
• bun outdated：检查过时的依赖包。  
• bun update：更新所有依赖包。    
• bun update <package>：更新指定的依赖包。  
• bun pm diff <package_name>：比较已安装的包和最新版本的包。  
• bun update <package_name> --latest：将指定包更新到最新版本。  

• 添加 后端rust依赖: bun tauri add clipboard-manager  

## 其他
1、在 src-tauri 文件夹中运行 cargo update 将获取所有依赖项的最新可用语义兼容版本。  
2、添加新前端组件 bunx shadcn-vue@latest add button  安装多个时，控件中间用空格隔开。  
