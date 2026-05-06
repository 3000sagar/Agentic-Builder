"use client";
import { useEffect, useRef, useState, useCallback } from "react";

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:4000";

interface WsMessage {
  type: string;
  payload: Record<string, unknown>;
}

interface UseWebSocketOptions {
  token: string;
  onMessage: (msg: WsMessage) => void;
}

export function useWebSocket({ token, onMessage }: UseWebSocketOptions) {
  const ws = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [clientId] = useState(() => crypto.randomUUID());
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>();
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  const connect = useCallback(() => {
    if (!token) return;
    const socket = new WebSocket(`${WS_URL}/ws?token=${encodeURIComponent(token)}&clientId=${clientId}`);
    ws.current = socket;

    socket.onopen = () => setConnected(true);
    socket.onclose = () => {
      setConnected(false);
      reconnectTimer.current = setTimeout(connect, 3000);
    };
    socket.onerror = () => socket.close();
    socket.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data as string) as WsMessage;
        onMessageRef.current(msg);
      } catch { /* ignore */ }
    };
  }, [token, clientId]);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current);
      ws.current?.close();
    };
  }, [connect]);

  const sendMessage = useCallback((type: string, payload: Record<string, unknown>) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ type, payload }));
    }
  }, []);

  return { sendMessage, connected };
}
