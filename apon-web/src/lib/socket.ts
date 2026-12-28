import { io, type Socket } from 'socket.io-client';
import { publicEnv } from '@/config/env';

let socketInstance: Socket | null = null;

export function getSocketClient(): Socket {
  if (!socketInstance) {
    socketInstance = io(publicEnv.socketUrl, {
      withCredentials: true,
      autoConnect: false,
      transports: ['websocket', 'polling'],
    });
  }
  return socketInstance;
}
