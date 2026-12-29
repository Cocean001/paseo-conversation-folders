import { defineTranslations, useTranslation } from '@getpaseo/plugin/client';

export const messages = defineTranslations({ resources: {
  en: { viewDescription: 'Organize agent chats from different servers in sidebar folders.' },
  'zh-CN': { viewDescription: '用文件夹整理不同服务器上的 Agent 对话。' },
} });

// English source text is the key, so untranslated strings fall back to English unchanged.
const zh: Record<string, string> = {
  'Switch view': '切换视图', 'Organize': '整理', 'Relations': '关系', 'Sidebar settings': '侧栏设置', 'This device': '仅此设备',
  'Needs approval': '等待授权', 'Failed': '执行失败', 'To review': '待查看', 'Idle': '空闲', 'Ended': '已结束',
  'Linked tasks': '关联任务', 'Independent tasks': '独立任务', 'Subtasks of {0}': '「{0}」的子任务',
  'Text size': '对话字号', 'Row spacing': '行间距', 'Compact': '紧凑', 'Regular': '适中', 'Relaxed': '宽松',
  'Relationship lines': '关系连线', 'Muted': '浅灰', 'Color': '彩色', 'Line width': '线条粗细', 'Tree indentation': '层级缩进',
  'Show status view': '显示状态视图', 'Show relations view': '显示关系视图', 'Show task sources': '显示任务来源',
  'Appearance': '外观', 'Views': '视图', 'Line color': '连线颜色', 'By task': '按任务组',
  'Mint': '薄荷绿', 'Blue': '蓝色', 'Violet': '紫色', 'Pink': '粉色', 'Amber': '琥珀色',
  'Corner radius': '圆角大小', 'Radius in pixels': '圆角像素值', 'Decrease radius': '减小圆角', 'Increase radius': '增大圆角',
  '0 = square · 24 = max': '0 直角 · 24 最圆',
  'Decrease indent': '减小缩进', 'Increase indent': '增大缩进', 'Indent in pixels': '缩进像素值',
  'Enter a whole number from {0} to {1}.': '请输入 {0} 到 {1} 之间的整数。',
  'Follow active conversation': '跟随当前对话', 'Live preview': '实时预览', 'Reset': '恢复默认',
  'Review dashboard': '检查数据面板', 'Check mobile layout': '检查手机布局',
  'Could not save. Close settings and try again.': '未能保存，请重新打开设置后再试。',
  'Search…': '搜索…', 'Clear search': '清空搜索',
  'Untitled conversation': '未命名对话', 'Untitled workspace': '未命名工作区', 'Search conversations…': '搜索对话…',
  'Search full transcripts for “{0}”': '在全文中搜索“{0}”',
  'Lists are sorted automatically, so conversations keep their places. To arrange them by hand, choose View options → Sort by → Custom order.': '列表正按规则自动排序，对话会留在原位。想手动排列，请在“视图与筛选 → 排序”里选“自定义顺序”。',
  'Loading…': '正在加载…', 'Loading folders…': '正在加载文件夹…', 'Saving…': '正在保存…',
  'New folder': '新建文件夹', 'New folder…': '新建文件夹…', 'New subfolder': '新建子文件夹', 'New subfolder…': '新建子文件夹…',
  'Cancel': '取消', 'Close': '关闭', 'Create': '创建', 'Save': '保存', 'Done': '完成', 'Remove': '移除',
  'Collapse all': '全部折叠', 'Restore expansion': '恢复展开', 'View options': '视图与筛选', 'Clear filters': '清除筛选',
  'Folder name…': '文件夹名称…', 'Subfolder name…': '子文件夹名称…', 'Unfiled': '未分组',
  'Add existing conversations to this tab.': '把已有对话加入这个标签页。', 'Choose conversations…': '选择对话…',
  'Choose a folder for the selected conversation': '为选中的对话选择文件夹', 'No matching conversations': '没有匹配的对话',
  'Drop conversations here': '把对话拖到这里', 'Rename': '重命名', 'Rename…': '重命名…', 'Move up': '上移', 'Delete folder': '删除文件夹',
  'Add conversations to this folder': '向此文件夹添加对话', 'Empty': '暂无对话', 'No projects': '没有项目', 'No connected servers': '没有已连接的服务器',
  'Group by': '分组', 'Custom folders': '自定义文件夹', 'Server': '服务器', 'Project': '项目', 'Server / Project': '服务器 / 项目',
  'Sort by': '排序', 'Last activity': '最近活动', 'Creation time': '创建时间', 'Title': '标题', 'Custom order': '自定义顺序',
  'Ascending': '升序', 'Descending': '降序', 'Titles': '标题显示', 'Single line': '单行', 'Multiline': '多行', 'Display': '显示',
  'Server labels': '服务器名称', 'Conversation counts': '对话数量', 'Loading color': '运行动画颜色', 'Loading · {0}': '运行动画 · {0}',
  'Spinner': '转圈', 'Orbit': '轨道', 'Pulse': '脉冲', 'Three dots': '三个点', 'Wave bars': '波浪条',
  'Host': '主机', 'All hosts': '全部主机', 'All projects': '全部项目', '{0} selected': '已选 {0} 个', 'Labels': '标签', 'All labels': '全部标签',
  'Show background workspaces': '显示后台工作区', 'Status': '状态', 'All': '全部', 'All conversations': '全部对话',
  'Running': '运行中', 'Needs attention': '需要处理', 'Errors': '出错', 'Custom tabs': '自定义标签页', 'On': '开', 'Off': '关',
  'Tab bar settings': '标签栏设置', 'Back to tab actions': '返回标签操作', '{0} chats': '{0} 条对话',
  'Rename server tab…': '重命名标签…', 'Rename server tab': '重命名服务器标签',
  'Restore original name': '恢复原名',
  'Only changes how {0} appears in FolderKit on this device.': '仅修改「{0}」在本机 FolderKit 中的显示名称。',
  'Pin tab': '置顶标签', 'Unpin tab': '取消置顶', 'Move left': '向左移动', 'Move right': '向右移动',
  'Show counts': '显示对话数量', 'Hide counts': '隐藏对话数量', 'Reset tab order': '恢复默认顺序', 'Reset order and pins': '重置顺序和置顶',
  'Show names': '显示完整名称', 'Show initials': '仅显示首字母', 'Show counts only': '仅显示数量',
  'Another server already uses this name.': '这个标签名称已被使用。',
  'Could not save server tabs. Please try again.': '未能保存服务器标签，请重试。',
  'Server tabs': '服务器标签页', 'Show server tabs': '显示服务器标签页', 'Name': '名称', 'Initial': '首字母', 'Count': '数量', 'Hidden': '隐藏',
  'Organize conversations…': '整理对话…', 'More actions': '更多操作', 'Recent': '最近', 'In progress': '进行中',
  'Open status view': '打开状态视图', 'Show all {0} chats': '显示全部 {0} 条对话',
    'Pinned': '置顶',
    'Pin conversation': '置顶对话',
    'Unpin conversation': '取消置顶',
    'Today': '今天',
    'Yesterday': '昨天',
    'Previous 7 days': '7 天内',
    'Previous 30 days': '30 天内',
    'Older': '更早', '{0} subtasks': '{0} 个子任务', 'Two lines': '两行', 'Projects': '项目', 'Folders': '文件夹', 'Servers': '服务器',
  'Enable custom tabs': '启用自定义标签页', 'New tab…': '新建标签页…', 'Rename tab…': '重命名标签页…', 'Close tab': '关闭标签页', 'Reopen {0}': '重新打开 {0}',
  'Choose conversations': '选择对话', 'Rename tab': '重命名标签页', 'New tab': '新建标签页', 'Tab name…': '标签页名称…',
  'Choose existing conversations for this tab. They stay on their original servers.': '为这个标签页选择已有对话，对话仍留在原来的服务器上。',
  'Name, icon & color…': '名称、图标和颜色…', 'Collapse': '折叠', 'Expand': '展开', 'New conversation': '新建对话',
  'Show {0} more': '显示更多（{0}）', 'Show less': '收起', 'Project appearance': '项目外观', 'Display name': '显示名称', 'Icon': '图标',
  'Choose icon': '选择图标', 'Search icons…': '搜索图标…', 'Custom emoji': '自定义表情', 'Icon color': '图标颜色', 'Upload image': '上传图片',
  'Restore default': '恢复默认', 'Offline': '离线', 'Connecting…': '正在连接…', 'Connection error': '连接出错',
  'Path copied': '路径已复制', 'Branch name copied': '分支名已复制',
  'Could not copy path. Try again.': '复制路径失败，请重试。', 'Could not copy branch name. Try again.': '复制分支名失败，请重试。',
  'Open workspace': '打开工作区', 'Copy path': '复制路径', 'Copy branch name': '复制分支名', 'Rename conversation…': '重命名对话…',
  'Rename workspace…': '重命名工作区…', 'Unpin workspace': '取消置顶工作区', 'Pin workspace': '置顶工作区', 'Labels…': '标签…',
  'Archive conversation…': '归档对话…', 'Delete conversation…': '删除对话…', 'Archive workspace…': '归档工作区…',
  'Rename conversation': '重命名对话', 'Rename workspace': '重命名工作区', 'Workspace labels': '工作区标签', 'Archive workspace?': '归档工作区？',
  'Delete conversation permanently?': '永久删除对话？', 'Archive conversation?': '归档对话？', 'Conversation name': '对话名称',
  'Default workspace name': '默认工作区名称', 'Label name': '标签名称', 'Workspace': '工作区',
  'Permanently delete “{0}” and its conversation history? Running work will stop. This cannot be undone. Workspace files and other conversations stay unchanged.': '永久删除“{0}”及其对话记录？正在运行的任务会停止，删除后无法恢复。工作区文件和其他对话不受影响。',
  'Archive “{0}” and all its conversations? Running work will stop. Files stay on disk.': '归档“{0}”及其中所有对话？正在运行的任务会停止，文件仍保留在磁盘上。',
  'Archive “{0}”? Running work will stop. Other conversations in this workspace stay active.': '归档“{0}”？正在运行的任务会停止，这个工作区里的其他对话不受影响。',
  'Changes the workspace name. Conversation and project names stay the same.': '只改工作区名称，对话和项目名称不变。',
  'Labels apply to the workspace and all its conversations.': '标签会显示在这个工作区的所有对话下。',
  'This label is already on the workspace.': '这个工作区已有此标签。', 'Remove label {0}': '移除标签 {0}',
  'Delete permanently': '永久删除', 'Archive': '归档', 'Add label': '添加标签',
  'Add conversations': '添加对话', 'Choose conversations for “{0}”.': '为“{0}”选择对话。', 'Current layout': '当前布局', 'Original sources': '原始来源',
  'Move from your sidebar’s folders and projects.': '从侧栏现有的文件夹和项目中挑选。', 'Browse conversations by server and workspace.': '按服务器和工作区浏览对话。',
  'Select all': '全选', 'Deselect all': '取消全选', 'No conversations to add': '没有可添加的对话',
  'No conversations in the current layout. Browse Original sources.': '当前布局里没有对话，请到“原始来源”里找。',
  '{0} workspaces': '{0} 个工作区', 'No workspaces on this server': '这台服务器上没有工作区', 'Add {0} conversations': '添加 {0} 个对话', 'Adding conversations…': '正在添加…',
};

let chinese = false;
/** Call at the view root. shortcut: one app language per client bundle; rows read it through t(). */
export function useAppLanguage() { chinese = useTranslation(messages).locale.toLowerCase().startsWith('zh'); }
export function t(text: string, ...args: Array<string | number>) {
  return (chinese ? zh[text] ?? text : text).replace(/\{(\d)\}/g, (_, index) => String(args[Number(index)] ?? ''));
}
const units: Record<string, string> = { m: '分钟', h: '小时', d: '天', w: '周', y: '年' };
/** Localizes activityTime() output: now, 5m, 3h, 2d, 1w, 1y. */
export function timeLabel(text: string) {
  if (!chinese) return text;
  return text === 'now' ? '刚刚' : text.replace(/^(\d+)([mhdwy])$/, (_, count, unit) => count + units[unit]);
}
