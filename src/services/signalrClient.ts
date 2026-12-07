import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';
import type { NotificationDto } from '@shared/contracts';
import type { PublicationStatus } from '@shared/types';
import { HUB_URL } from '@/config/env';

export type SignalRConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting';

export interface PublicationStatusEvent {
  gameId: string;
  versionId: string;
  status: PublicationStatus;
  message: string;
}

export interface CatalogUpdatedEvent {
  gameId: string;
  action: string;
}

interface SignalRCallbacks {
  onStatusChange: (status: SignalRConnectionStatus) => void;
  onNotification: (notification: NotificationDto) => void;
  onPublicationStatusChanged?: (event: PublicationStatusEvent) => void;
  onCatalogUpdated?: (event: CatalogUpdatedEvent) => void;
}

class SignalRManager {
  private connection: HubConnection | null = null;
  private activeToken: string | null = null;

  async start(token: string | null, callbacks: SignalRCallbacks): Promise<void> {
    if (!token) {
      await this.stop(callbacks.onStatusChange);
      return;
    }

    if (
      this.connection &&
      this.activeToken === token &&
      (this.connection.state === HubConnectionState.Connected ||
        this.connection.state === HubConnectionState.Connecting)
    ) {
      return;
    }

    await this.stop();
    this.activeToken = token;
    callbacks.onStatusChange('connecting');

    const conn = new HubConnectionBuilder()
      .withUrl(HUB_URL, {
        accessTokenFactory: () => token,
      })
      .withAutomaticReconnect([1000, 3000, 8000, 15000])
      .configureLogging(LogLevel.Warning)
      .build();

    conn.on('ReceiveNotification', (notification: NotificationDto) => {
      callbacks.onNotification(notification);
    });

    conn.on('PublicationStatusChanged', (event: PublicationStatusEvent) => {
      callbacks.onPublicationStatusChanged?.(event);
    });

    conn.on('CatalogUpdated', (event: CatalogUpdatedEvent) => {
      callbacks.onCatalogUpdated?.(event);
    });

    conn.onreconnecting(() => {
      callbacks.onStatusChange('reconnecting');
    });

    conn.onreconnected(() => {
      callbacks.onStatusChange('connected');
    });

    conn.onclose(() => {
      callbacks.onStatusChange('disconnected');
    });

    this.connection = conn;

    try {
      await conn.start();
      if (this.connection === conn) {
        callbacks.onStatusChange('connected');
      }
    } catch {
      if (this.connection === conn) {
        callbacks.onStatusChange('disconnected');
      }
    }
  }

  async stop(onStatusChange?: (status: SignalRConnectionStatus) => void): Promise<void> {
    this.activeToken = null;
    const existing = this.connection;
    this.connection = null;
    if (existing) {
      try {
        await existing.stop();
      } catch {
        // Ignore stop errors during teardown
      }
    }
    onStatusChange?.('disconnected');
  }
}

export const signalRManager = new SignalRManager();
