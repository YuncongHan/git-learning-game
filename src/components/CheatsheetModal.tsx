import { BookOpen, X } from 'lucide-react';

interface CheatsheetModalProps {
  onInsertCommand: (cmd: string) => void;
  onClose: () => void;
}

const GROUPS = [
  {
    title: '1. 初始化与基础提交流程',
    items: [
      { cmd: 'git init', desc: '在当前目录初始化 Git 本地版本库' },
      { cmd: 'git status', desc: '查看工作区、暂存区与冲突状态' },
      { cmd: 'git add .', desc: '将所有改动加入暂存区 (或标记冲突已解决)' },
      { cmd: 'git commit -m "feat: msg"', desc: '将暂存区快照提交到版本库生成新 Commit' },
      { cmd: 'git log --oneline', desc: '简洁查看当前 HEAD 历史提交链' },
      { cmd: 'git diff', desc: '查看工作区与暂存区差异 (加 --staged 看暂存区)' },
    ],
  },
  {
    title: '2. 分支与 HEAD 指针操作',
    items: [
      { cmd: 'git branch', desc: '列出所有本地分支' },
      { cmd: 'git branch feature', desc: '在当前 HEAD 处新建分支（不切换）' },
      { cmd: 'git switch -c feature', desc: '新建并立即切换到 feature 分支' },
      { cmd: 'git switch main', desc: '切换回 main 分支' },
      { cmd: 'git checkout c1', desc: '直接检出指定提交（体验分离 HEAD）' },
      { cmd: 'git branch -d feature', desc: '删除已合并的分支' },
    ],
  },
  {
    title: '3. 合并与变基整理历史',
    items: [
      { cmd: 'git merge feature', desc: '将 feature 分支合并到当前分支（FF 或三方合并）' },
      { cmd: 'git merge --abort', desc: '放弃当前有冲突的合并并恢复工作区' },
      { cmd: 'git rebase main', desc: '将当前分支的提交线性重放到 main 之上' },
      { cmd: 'git rebase --continue', desc: '解决变基冲突并 git add 后继续变基' },
    ],
  },
  {
    title: '4. 远程 GitHub 同步',
    items: [
      { cmd: 'git remote add origin https://github.com/demo/git-game.git', desc: '关联远程 origin 仓库地址' },
      { cmd: 'git remote -v', desc: '查看已配置的远程仓库' },
      { cmd: 'git fetch origin', desc: '仅拉取远程提交并更新 origin/* 跟踪指针' },
      { cmd: 'git pull origin main', desc: 'fetch + merge 同步并整合远程改动' },
      { cmd: 'git push -u origin main', desc: '推送本地提交至远程分支' },
    ],
  },
  {
    title: '5. 虚拟工作区辅助指令',
    items: [
      { cmd: 'ls', desc: '列出工作区所有文件' },
      { cmd: 'cat config.json', desc: '查看文件内容（含冲突标记高亮）' },
      { cmd: 'echo "hello" > app.js', desc: '向工作区文件写入内容（>> 为追加）' },
      { cmd: 'resolve config.json --theirs', desc: '快速选择冲突方案（--ours / --theirs / --both）' },
    ],
  },
];

export function CheatsheetModal({ onInsertCommand, onClose }: CheatsheetModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700/90 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <BookOpen className="h-4 w-4 text-sky-400" />
            <span>Git 常用命令速查表</span>
            <span className="text-xs font-normal text-slate-400">（点击任意命令填入终端）</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <h4 className="text-xs font-semibold text-sky-300">{group.title}</h4>
              <div className="divide-y divide-slate-800/70 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/75">
                {group.items.map((item) => (
                  <button
                    key={item.cmd}
                    type="button"
                    onClick={() => {
                      onInsertCommand(item.cmd);
                      onClose();
                    }}
                    className="flex w-full flex-col justify-between gap-1 px-3.5 py-2 text-left transition hover:bg-sky-500/10 sm:flex-row sm:items-center cursor-pointer"
                  >
                    <code className="font-mono text-xs text-emerald-300">{item.cmd}</code>
                    <span className="text-[11.5px] text-slate-400">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
