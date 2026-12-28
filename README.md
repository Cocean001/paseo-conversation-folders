# FolderKit · Chat Folders

[简体中文](README.zh-CN.md)

Put chats from different servers into folders, group them by project, and switch tabs. Track active tasks and subtasks, and search or filter chats.

## Install

Requires Paseo `>=0.16.0-beta.1 <0.23.0` on the daemon and clients.

```sh
paseo plugin install https://github.com/Cocean001/paseo-conversation-folders
```

## Get started

1. Open **Settings** in Paseo and select **Sidebar** on the left.
2. Under **Sidebar view**, open the **View** dropdown.
3. Choose **FolderKit · Chat Folders**, then select **Back**.

Chats are grouped by project on first use. Select a project to see its chats. Chats without a project appear in **Unfiled**.

Set this once per device. To switch back, choose the default view in step 3.

## Features

- To switch between servers, go to **View options → Server tabs → Show server tabs**.
- **Organize**, **Status**, and **Relations** separate folder management, task health, and parent/subtask trees. The Status view prioritizes approvals and errors; Relations keeps each task family together and follows the active conversation.
- **Sidebar settings** are per device: tune text size, row spacing, line visibility/color/width, 8–40 px tree indentation, and 0–24 px corner radius. Changes preview before saving.
- Right-click or long-press a server tab to rename its local display label, pin it, or move it left/right. The tab-bar submenu changes name/count display. These settings never rename the actual server or change its filter.
- Workspace labels appear below conversation titles and can also filter chats. Copy-path and copy-branch actions confirm success or failure with a toast.
- The search box at the top filters conversations by title. While it has text and the host runs the Transcript Search plugin, **Search full transcripts for “…”** below it opens that plugin with the same query. **In progress** lists what is running, waiting for your approval, or finished but unread, across all projects; fold it from its heading.
- **Pin conversation** in a conversation's menu keeps it in **Pinned** above everything else, newest pin first, on every device connected to the host. A pinned conversation leaves its project list until you unpin it; search and status filters still find it there.
- When the sidebar is short (a small window, or many Paseo header and footer items), rows get denser: titles default to one line, **In progress** shows at most three rows when opened, and section headings shrink.
- **In progress** starts folded to its heading (with its count) when lists are sorted by latest activity, since its conversations already sit at the top of their projects, and on short sidebars. Opening or folding it yourself is remembered per device, as is a title-line choice.
- Subtasks a conversation starts are folded under it behind a count. A subtask appears in **In progress** only when it asks for permission, and the count turns amber when a subtask needs approval or failed. Search and status filters list subtasks directly.
- Titles use two lines on desktop and one on phones and tablets; change it per device in **View options → Titles**. A title that opens with a pasted session id is shown without it; search still matches the id.
- In the project view each project shows its latest ten conversations with **Show more** for the rest, and uses the same colored initial tile as Paseo’s own sidebar. Hover a project and press **+** to start a new conversation in it. When sorted by activity or creation time, a project's list is split into Today, Yesterday, Previous 7 days, Previous 30 days, and Older. Sorted by activity, running conversations stay on top in the order they were created, so they don't swap places every time one of them replies.
- Create folders with the **New folder** button or a server’s **More → New folder…**. Folders support one level of children; deleting a folder keeps its conversations.
- Drag conversations, folders, and projects to move or reorder them. Drop on the upper or lower half of a row to insert a conversation before or after it. Reordering a list leaves the sidebar’s sort setting unchanged. On a phone, long-press a row and move your finger; the list scrolls when you reach its edge. Lists hold their order while you drag, even when running conversations update. Dropping a project on another project, or on that project's open list, reorders it and never nests it. Folder **+** lets you select conversations from **Current layout** or **Original sources** (server → workspace).
- Create separate tabs from **View options → Custom tabs → New tab…**; the tab strip appears once a tab exists. Each tab has its own folders. Closing a tab keeps its contents; reopen it from the same menu.
- Use **View options** for grouping, sorting, status, and display settings. **Collapse all → Restore expansion** restores the previous branch states.
- A project’s **More** menu starts a new conversation or changes its display name, icon, emoji, color, or image. Images support PNG, JPEG, and WebP up to 128 KB on desktop and web.
- Right-click a conversation, use **More**, or long-press on a phone or tablet and release without moving for rename, pin, labels, copy, archive, and deletion where available. Archive and deletion require confirmation; workspace actions affect the whole workspace.
- The interface follows Paseo’s language setting. English and Simplified Chinese are included.

Folders, order, project appearance, and display settings are saved in Paseo’s plugin settings, shared by every connected client, and update live. Folded branches, **Show more**, title lines, and the selected tab are remembered on each device. Conversations keep their original server, workspace, and files. The plugin does not upload this information to an external service.

## Limits

Conversation rename and permanent deletion run the Paseo CLI on the plugin host; on Windows the plugin runs the CLI bundled with the Paseo desktop app, without a shell. Use the source server’s native controls for remote conversations. Permanent deletion removes conversation history.

Background helper agents, which Paseo hides from its own lists, are not listed. Project tiles match Paseo’s colors for directory projects; a Git project with a remote can get a different color because plugins cannot read the remote.

Touch drag was checked in a phone-sized browser with simulated touch, not yet on a physical phone. In the manual folder view, reorder folders on a phone with **Move up**. Concurrent use of two real servers has not completed acceptance checks. Manual mark-as-unread and open-in-file-manager are unavailable through the current API.
