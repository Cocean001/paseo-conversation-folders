# FolderKit · Chat Folders

[简体中文](README.zh-CN.md)

Organize agent chats from different servers in sidebar folders.

## Install

Requires Paseo `>=0.16.0-beta.1 <0.23.0` on the daemon and clients.

```sh
paseo plugin install https://github.com/Cocean001/paseo-conversation-folders
```

After installing, go to **Settings** → **Sidebar** → **View** and select **FolderKit · Chat Folders**.

## Features

- Group chats by project. Drag them across servers or reorder them within a folder.
- Give each tab its own set of folders.
- Pin chats, search by title, and filter by status or label.
- See which tasks are running, need approval, or failed. Expand a task to see its subtasks.
- Customize server tabs, text size, spacing, corners, and tree lines.

## Updates

- **0.2.0-beta.4**: New installs group chats by project and hide server tabs. Added Status and Relations views and fixed a flicker when switching chats.
- **0.2.0-beta.3**: Renamed the plugin to FolderKit and updated the English and Chinese screenshots and drag demos.
- **0.2.0-beta.2**: Dragging is smoother. Moving one chat keeps the others in order.

Deleting a folder keeps its chats. Permanently deleting a chat removes its history. Rename or delete remote chats on their source server.
