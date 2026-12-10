import { BookOpen, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

interface CheatsheetModalProps {
  onInsertCommand: (cmd: string) => void;
  onClose: () => void;
}

export function CheatsheetModal({ onInsertCommand, onClose }: CheatsheetModalProps) {
  const { tr } = useI18n();

  const groups = [
    {
      title: tr('1. 初始化与基础提交 (L1)', '1. Init & Basic Commits (L1)'),
      items: [
        { cmd: 'git init', desc: tr('在当前目录初始化 Git 本地版本库', 'Initialize a local Git repository') },
        { cmd: 'git status', desc: tr('查看工作区、暂存区与冲突状态', 'Inspect Working Dir, Staging, and conflicts') },
        { cmd: 'git add .', desc: tr('将所有改动加入暂存区 (或标记冲突已解决)', 'Stage all changes (or mark conflict resolved)') },
        { cmd: 'git commit -m "feat: msg"', desc: tr('将暂存区快照提交到版本库生成新 Commit', 'Commit staged snapshot to repository') },
        { cmd: 'git log --oneline', desc: tr('简洁查看当前 HEAD 历史提交链', 'View compact commit history from HEAD') },
        { cmd: 'git diff', desc: tr('查看工作区与暂存区差异 (加 --staged 看暂存区)', 'View unstaged diff (add --staged for Index)') },
      ],
    },
    {
      title: tr('2. 分支、合并与基础变基 (L2–L4)', '2. Branches, Merge & Rebase (L2–L4)'),
      items: [
        { cmd: 'git switch -c feature', desc: tr('新建并立即切换到 feature 分支', 'Create and switch to branch feature') },
        { cmd: 'git switch main', desc: tr('切换回 main 分支', 'Switch back to main') },
        { cmd: 'git checkout c1', desc: tr('直接检出指定提交（体验分离 HEAD）', 'Checkout a commit directly (detached HEAD)') },
        { cmd: 'git merge feature', desc: tr('合并目标分支到当前分支（FF 或三方合并）', 'Merge target branch (FF or 3-way merge)') },
        { cmd: 'git rebase main', desc: tr('将当前分支的提交线性重放到 main 之上', 'Replay current branch commits onto main') },
      ],
    },
    {
      title: tr('3. 远程同步与 GitHub Pull Request (L5 & L12)', '3. Remotes & GitHub Pull Requests (L5 & L12)'),
      items: [
        { cmd: 'git remote add origin https://github.com/demo/git-game.git', desc: tr('关联远程 origin 仓库', 'Link remote origin repository') },
        { cmd: 'git pull origin main', desc: tr('fetch + merge 同步并整合远程改动', 'Fetch and integrate remote updates') },
        { cmd: 'git push -u origin main', desc: tr('推送本地分支至远程 GitHub 仓库', 'Push local branch to GitHub') },
        { cmd: 'gh pr create --title "feat: search"', desc: tr('在模拟 GitHub 创建 Pull Request', 'Open a simulated GitHub Pull Request') },
        { cmd: 'gh pr merge 1 --squash', desc: tr('按 --merge / --squash / --rebase 合并 PR', 'Merge PR via --merge, --squash, or --rebase') },
      ],
    },
    {
      title: tr('4. 进阶历史操控与救场神器 (L6–L11)', '4. Advanced History Tools (L6–L11)'),
      items: [
        { cmd: 'git cherry-pick c4', desc: tr('精准摘取单个提交并复制到当前分支', 'Copy a single commit patch onto HEAD') },
        { cmd: 'git reset --soft HEAD~1', desc: tr('仅回退指针，改动保留在暂存区', 'Move HEAD back while keeping changes staged') },
        { cmd: 'git reset --hard c2', desc: tr('强制将指针、暂存区与工作区回退到 c2', 'Reset HEAD, Index, and Working Dir to c2') },
        { cmd: 'git revert c2', desc: tr('生成反向提交安全撤销公共历史中的 Bug', 'Safely undo c2 by creating an inverse commit') },
        { cmd: 'git stash push -m "wip"', desc: tr('将未提交改动压入储藏栈并恢复干净工作区', 'Stash dirty workspace changes cleanly') },
        { cmd: 'git stash pop', desc: tr('弹出最近一次储藏记录并还原现场', 'Apply and drop latest stash entry') },
        { cmd: 'git reflog', desc: tr('查看 HEAD 历次移动轨迹，找回误删孤立提交', 'Inspect HEAD history to rescue lost commits') },
        { cmd: 'git rebase -i main', desc: tr('打开交互式变基弹窗压缩（Squash）多个提交', 'Open interactive rebase squash planner') },
      ],
    },
    {
      title: tr('5. 虚拟工作区辅助指令', '5. Virtual Workspace Helpers'),
      items: [
        { cmd: 'ls / cat <file>', desc: tr('列出工作区文件 / 查看文件内容', 'List files / inspect file content') },
        { cmd: 'echo "hello" > app.js', desc: tr('向工作区文件写入内容（>> 为追加）', 'Write to file (use >> to append)') },
        { cmd: 'edit bug.ts "export const fixed = true;"', desc: tr('直接更新工作区文件内容', 'Edit a virtual working file directly') },
        { cmd: 'resolve config.json --theirs', desc: tr('快速选择冲突方案（--ours / --theirs / --both）', 'Resolve conflict via --ours / --theirs / --both') },
      ],
    },
  ];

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
            <span>{tr('Git 常用命令速查表', 'Git Command Cheatsheet')}</span>
            <span className="hidden text-xs font-normal text-slate-400 sm:inline">
              {tr('（点击任意命令填入终端）', '(click any command to insert)')}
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
          {groups.map((group) => (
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
