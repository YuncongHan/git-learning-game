import { BookOpen, X } from 'lucide-react';

interface CheatsheetModalProps {
  onInsertCommand: (cmd: string) => void;
  onClose: () => void;
}

const GROUPS = [
  {
    title: '1. 初始化与基础提交 (L1)',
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
    title: '2. 分支、合并与基础变基 (L2–L4)',
    items: [
      { cmd: 'git switch -c feature', desc: '新建并立即切换到 feature 分支' },
      { cmd: 'git switch main', desc: '切换回 main 分支' },
      { cmd: 'git checkout c1', desc: '直接检出指定提交（体验分离 HEAD）' },
      { cmd: 'git merge feature', desc: '合并目标分支到当前分支（FF 或三方合并）' },
      { cmd: 'git rebase main', desc: '将当前分支的提交线性重放到 main 之上' },
    ],
  },
  {
    title: '3. 远程同步与 GitHub Pull Request (L5 & L12)',
    items: [
      { cmd: 'git remote add origin https://github.com/demo/git-game.git', desc: '关联远程 origin 仓库' },
      { cmd: 'git pull origin main', desc: 'fetch + merge 同步并整合远程改动' },
      { cmd: 'git push -u origin main', desc: '推送本地分支至远程 GitHub 仓库' },
      { cmd: 'gh pr create --title "feat: search"', desc: '在模拟 GitHub 创建 Pull Request' },
      { cmd: 'gh pr merge 1 --squash', desc: '按 --merge / --squash / --rebase 合并 PR' },
    ],
  },
  {
    title: '4. 进阶历史操控与救场神器 (L6–L11)',
    items: [
      { cmd: 'git cherry-pick c4', desc: '精准摘取单个提交并复制到当前分支' },
      { cmd: 'git reset --soft HEAD~1', desc: '仅回退指针，改动保留在暂存区' },
      { cmd: 'git reset --hard c2', desc: '强制将指针、暂存区与工作区回退到 c2' },
      { cmd: 'git revert c2', desc: '生成反向提交安全撤销公共历史中的 Bug' },
      { cmd: 'git stash push -m "wip"', desc: '将未提交改动压入储藏栈并恢复干净工作区' },
      { cmd: 'git stash pop', desc: '弹出最近一次储藏记录并还原现场' },
      { cmd: 'git reflog', desc: '查看 HEAD 历次移动轨迹，找回误删孤立提交' },
      { cmd: 'git rebase -i main', desc: '打开交互式变基弹窗压缩（Squash）多个提交' },
    ],
  },
  {
    title: '5. 虚拟工作区辅助指令',
    items: [
      { cmd: 'ls / cat <file>', desc: '列出工作区文件 / 查看文件内容' },
      { cmd: 'echo "hello" > app.js', desc: '向工作区文件写入内容（>> 为追加）' },
      { cmd: 'edit bug.ts "export const fixed = true;"', desc: '直接更新工作区文件内容' },
      { cmd: 'resolve config.json --theirs', desc: '快速选择冲突方案（--ours / --theirs / --both）' },
    ],
  },
];

export function CheatsheetModal({ onInsertCommand, onClose }: CheatsheetModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-slate-700/90 bg-slate-900 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <BookOpen className="h-4 w-4 text-sky-400" />
            <span>Git 常用命令速查表</span>
            <span className="hidden text-xs font-normal text-slate-400 sm:inline">
              （点击任意命令填入终端）
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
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
                    className="flex w-full flex-col justify-between gap-1 px-3.5 py-2.5 text-left transition hover:bg-sky-500/10 sm:flex-row sm:items-center cursor-pointer"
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
