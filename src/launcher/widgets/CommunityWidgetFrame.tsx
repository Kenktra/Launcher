import { useEffect, useMemo, useRef, useState } from 'react';
import { useThemeStore } from '@/stores/themeStore';
import { notifyLauncher } from '@/launcher/notifications/service';
import {
  WidgetBridge,
  buildWidgetSrcDoc,
  type CommunityWidgetManifest,
  type WidgetThemePayload,
} from './types';

/**
 * Exécute un widget communautaire dans une iframe isolée (`sandbox="allow-scripts"`).
 * Aucun accès au DOM du launcher, aucun réseau (CSP), messages filtrés par
 * `WidgetBridge` (permissions, quota, débit).
 */
export function CommunityWidgetFrame({ manifest }: { manifest: CommunityWidgetManifest }) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const bridgeRef = useRef<WidgetBridge | null>(null);
  const [error, setError] = useState<string | null>(null);
  const theme = useThemeStore((state) => state.activeTheme);
  const themePayload: WidgetThemePayload = useMemo(
    () => ({
      accent: theme.accentPrimary,
      text: theme.textPrimary,
      muted: theme.textMuted,
      surface: theme.surface,
      radius: theme.radiusCard ?? 12,
    }),
    [theme],
  );
  const srcDoc = useMemo(() => buildWidgetSrcDoc(manifest, themePayload), [manifest, themePayload]);

  useEffect(() => {
    bridgeRef.current = new WidgetBridge(manifest);
    setError(null);
  }, [manifest]);

  useEffect(() => {
    const frame = iframeRef.current;
    if (frame?.contentWindow) {
      frame.contentWindow.postMessage({ onnxWidget: true, type: 'theme', theme: themePayload }, '*');
    }
  }, [themePayload]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const frame = iframeRef.current;
      if (!frame || event.source !== frame.contentWindow) return;
      const data = event.data as
        | { onnxWidget?: unknown; type?: string; id?: number; message?: string; [key: string]: unknown }
        | null;
      if (!data || typeof data !== 'object' || data.onnxWidget !== true) return;
      if (data.type === 'error') {
        setError(String(data.message ?? 'Erreur du widget').slice(0, 160));
        return;
      }
      if (data.type === 'theme:get') {
        const allowed = manifest.permissions.includes('theme:read');
        frame.contentWindow?.postMessage(
          {
            onnxWidget: true,
            type: 'reply',
            id: data.id,
            payload: allowed ? { type: 'theme', theme: themePayload } : { error: 'permission-refusee' },
          },
          '*',
        );
        return;
      }
      const bridge = bridgeRef.current;
      if (!bridge) return;
      const result = bridge.handle(data, true);
      if (result.notify) {
        notifyLauncher({
          category: 'event',
          title: result.notify.title,
          body: result.notify.body,
          priority: 'normal',
          source: `widget:${manifest.id}`,
        });
      }
      if (data.id !== undefined) {
        frame.contentWindow?.postMessage(
          {
            onnxWidget: true,
            type: 'reply',
            id: data.id,
            payload: result.reply ?? (result.error ? { error: result.error } : null),
          },
          '*',
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [manifest, themePayload]);

  return (
    <div className="relative h-full min-h-[72px] w-full">
      {error ? (
        <p className="mb-1 rounded-md border border-amber-300/25 bg-amber-300/10 px-2 py-1 text-[10px] text-amber-100">
          {error}
        </p>
      ) : null}
      <iframe
        ref={iframeRef}
        title={`Widget communautaire ${manifest.name}`}
        sandbox="allow-scripts"
        srcDoc={srcDoc}
        onLoad={() => {
          iframeRef.current?.contentWindow?.postMessage(
            { onnxWidget: true, type: 'theme', theme: themePayload },
            '*',
          );
        }}
        className="h-full min-h-[72px] w-full rounded-lg border-0 bg-transparent"
      />
    </div>
  );
}
