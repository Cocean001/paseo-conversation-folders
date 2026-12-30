import type { RefObject } from 'react';
import type { PluginSidebarViewProps } from '@getpaseo/plugin/client';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View, type TextStyle } from 'react-native';
import { t } from './i18n';
import { useControlRadius } from './layout-context';
import { EntryReveal, FeedbackPressable as Button, Glyph } from './visuals';
import { revealConversation, touchMenu } from './web';

type Props = {
  view: PluginSidebarViewProps;
  open: boolean;
  busy: boolean;
  value: string;
  error?: string | null;
  host?: string;
  disabled?: boolean;
  rename?: boolean;
  child?: boolean;
  submitInFooter?: boolean;
  focusRef?: RefObject<TextInput | null>;
  change(value: string): void;
  submit(): void;
  cancel(): void;
};

/** The section heading already has Cancel. A server's inline editor needs its own. */
export function FolderEntry({ view, open, value, busy, disabled, error, host, rename, child, submitInFooter, focusRef, change, submit, cancel }: Props) {
  const localInput = useRef<TextInput>(null);
  const input = focusRef ?? localInput;
  const [focused, setFocused] = useState(false);
  const touch = touchMenu(view);
  const web = view.layout.platform === 'web';
  const c = view.theme.colors;
  const radius = useControlRadius();
  const editable = open && !busy && !disabled;
  const ready = editable && !!value.trim();
  const label = t(rename ? 'Save' : 'Create');
  const height = touch ? 44 : 28;
  const buttonSize = touch ? 44 : 28;
  const dismiss = () => { if (open && !busy) cancel(); };

  useEffect(() => {
    if (!open) { input.current?.blur(); return; }
    // Native can ignore focus while the reveal is still clipped to zero height.
    if (!web) {
      const timer = setTimeout(() => input.current?.focus(), 140);
      return () => clearTimeout(timer);
    }
    input.current?.focus();
    if (input.current) return revealConversation(input.current);
  }, [open, web]);

  return <EntryReveal open={open} height={height + 16}>
    <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 8, marginTop: 2, gap: 4 }}
      {...(web ? { onKeyDown: (event: { key: string; stopPropagation(): void }) => {
        if (event.key === 'Escape') { event.stopPropagation(); dismiss(); }
      } } : {})}>
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', paddingLeft: 10,
        paddingRight: submitInFooter ? 10 : 3, paddingVertical: 3, borderWidth: 1, borderRadius: radius,
        backgroundColor: c.surface0, borderColor: error ? c.statusDanger : focused ? c.accent : c.border }}>
        <Glyph name="folder" size={16} color={focused ? c.accent : c.foregroundMuted} />
        <TextInput ref={input} accessibilityLabel={host ? t('Folder name on {0}', host) : t('Folder name')}
          placeholder={t(child ? 'Subfolder name…' : 'Folder name…')} placeholderTextColor={c.foregroundMuted}
          value={value} onChangeText={change} editable={editable} maxLength={60} selectTextOnFocus={rename}
          autoCapitalize="none" autoCorrect={false} returnKeyType="done" blurOnSubmit={false}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          onKeyPress={event => { if (event.nativeEvent.key === 'Escape') dismiss(); }}
          onSubmitEditing={() => { if (ready) submit(); }}
          style={{ flex: 1, minWidth: 0, height, paddingVertical: 0, paddingHorizontal: 7,
            color: c.foreground, fontSize: touch ? (web ? 16 : 15) : 13,
            ...(web ? { outlineStyle: 'none' } : {}) } as TextStyle} />
        {!submitInFooter && <Button theme={view.theme} accessibilityRole="button" disabled={!ready}
          accessibilityLabel={busy ? t(host ? 'Creating folder' : 'Saving folder') : host ? t('Create folder') : label}
          accessibilityState={{ busy, disabled: !ready }} onPress={submit}
          hoverBackground="transparent" cornerRadius={Math.max(0, radius - 4)}
          style={{ width: buttonSize, height: buttonSize, paddingHorizontal: 0,
            alignItems: 'center', justifyContent: 'center', opacity: ready ? 1 : 0.45 }}>
          {busy ? <ActivityIndicator size="small" color={c.foregroundMuted} /> : <Glyph name="check" size={16} color={ready ? c.foreground : c.foregroundMuted} />}
        </Button>}
      </View>
      {host && <Button theme={view.theme} accessibilityRole="button" accessibilityLabel={t('Cancel')}
        disabled={!open || busy} onPress={dismiss} style={{ width: height, height, alignItems: 'center', justifyContent: 'center' }}>
        <Glyph name="close" size={16} color={c.foregroundMuted} />
      </Button>}
    </View>
  </EntryReveal>;
}
