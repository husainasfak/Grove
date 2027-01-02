"use client";
import { CommentsExtension } from "@blocknote/core/comments";
import { SideMenuExtension } from "@blocknote/core/extensions";
import { BlockColorsItem, DragHandleMenu, RemoveBlockItem, SideMenu, TableColumnHeaderItem, TableRowHeaderItem, useBlockNoteEditor, useComponentsContext, useDictionary, useExtensionState, usePortalElement, type SideMenuProps } from "@blocknote/react";
import { createContext, useContext } from "react";
import type * as Y from "yjs";
import { copyBlockToNote } from "@/lib/move-block";
import { BLOCKS } from "../doc-toolbar";
import { byRecent, canEdit, useWs } from "../shell";
import { toast } from "../ui";
import { day } from "./task";

/* eslint-disable @typescript-eslint/no-explicit-any */
const withoutIds = ({ id, children, ...block }: any): any => (void id, { ...block, children: children?.map(withoutIds) });

/** What "Move to file" needs to know about the open note. */
export const NoteContext = createContext<{ docId: string; fragment: Y.XmlFragment; url: string } | null>(null);

/** The ⋮⋮ menu: BlockNote's own items plus "Turn into", "Duplicate", "Copy block link", "Comment" and "Move to file". */
function BlockMenu() {
  const C = useComponentsContext()!;
  const dict = useDictionary();
  const portal = usePortalElement();
  const ws = useWs();
  const note = useContext(NoteContext);
  const editor = useBlockNoteEditor<any, any, any>();
  const block: any = useExtensionState(SideMenuExtension, { editor, selector: (s) => (s ? editor.getBlock(s.blockId) : undefined) });
  if (!block) return null;

  const turnInto = (key: string) => {
    const [type, level] = key.split(":");
    editor.updateBlock(block.id, { type, props: level ? { level: +level } : type === "task" ? { day: day() } : {} } as any);
  };

  // comments attach to text, so select the block's own text and open the composer on it
  const comment = () => setTimeout(() => { // after the menu has closed and handed focus back
    editor.setTextCursorPosition(block.id, "start");
    const { $from } = editor.prosemirrorState.selection;
    editor._tiptapEditor.commands.setTextSelection({ from: $from.start(), to: $from.end() });
    editor.focus();
    editor.getExtension(CommentsExtension)?.startPendingComment();
  });
  const copyLink = () => navigator.clipboard.writeText(`${location.origin}${location.pathname}#${block.id}`).then(() => toast("Block link copied"), () => toast.error("Couldn't copy the link"));

  const files = note && ws ? ws.nodes.filter((n) => n.type === "doc" && n.id !== note.docId && canEdit(n)).sort(byRecent) : [];
  const move = async (to: string, name: string) => {
    try {
      await copyBlockToNote(note!.fragment, block.id, note!.url, to);
      editor.removeBlocks([block.id]); // only now that the other note has it
      toast(`Moved to “${name || "Untitled"}”`);
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <DragHandleMenu>
      {Array.isArray(block.content) && ( // text blocks only: a table or image has nothing to turn into
        <C.Generic.Menu.Root position="right" sub portalElement={portal}>
          <C.Generic.Menu.Trigger sub>
            <C.Generic.Menu.Item className="bn-menu-item" subTrigger>Turn into</C.Generic.Menu.Item>
          </C.Generic.Menu.Trigger>
          <C.Generic.Menu.Dropdown sub className="bn-menu-dropdown">
            {BLOCKS.map(([key, label]) => <C.Generic.Menu.Item key={key} className="bn-menu-item" checked={key === (block.type === "heading" ? `heading:${block.props.level}` : block.type)} onClick={() => turnInto(key)}>{label}</C.Generic.Menu.Item>)}
          </C.Generic.Menu.Dropdown>
        </C.Generic.Menu.Root>
      )}
      <BlockColorsItem>{dict.drag_handle.colors_menuitem}</BlockColorsItem>
      <C.Generic.Menu.Item className="bn-menu-item" onClick={() => editor.insertBlocks([withoutIds(block)], block.id, "after")}>Duplicate</C.Generic.Menu.Item>
      <C.Generic.Menu.Item className="bn-menu-item" onClick={copyLink}>Copy block link</C.Generic.Menu.Item>
      {Array.isArray(block.content) && block.content.length > 0 && <C.Generic.Menu.Item className="bn-menu-item" onClick={comment}>Comment</C.Generic.Menu.Item>}
      {files.length > 0 && (
        <C.Generic.Menu.Root position="right" sub portalElement={portal}>
          <C.Generic.Menu.Trigger sub>
            <C.Generic.Menu.Item className="bn-menu-item" subTrigger>Move to file</C.Generic.Menu.Item>
          </C.Generic.Menu.Trigger>
          <C.Generic.Menu.Dropdown sub className="bn-menu-dropdown bn-file-list">
            {files.map((n) => <C.Generic.Menu.Item key={n.id} className="bn-menu-item" onClick={() => move(n.id, n.name)}>{n.name || "Untitled"}</C.Generic.Menu.Item>)}
          </C.Generic.Menu.Dropdown>
        </C.Generic.Menu.Root>
      )}
      <TableRowHeaderItem>{dict.drag_handle.header_row_menuitem}</TableRowHeaderItem>
      <TableColumnHeaderItem>{dict.drag_handle.header_column_menuitem}</TableColumnHeaderItem>
      <div className="bn-delete"><RemoveBlockItem>{dict.drag_handle.delete_menuitem}</RemoveBlockItem></div>
    </DragHandleMenu>
  );
}

export const BlockSideMenu = (props: SideMenuProps) => <SideMenu {...props} dragHandleMenu={BlockMenu} />;
