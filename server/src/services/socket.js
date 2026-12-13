import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Group } from '../models/Group.js';

let ioInstance = null;

export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.clientUrls,
      methods: ['GET', 'POST'],
    },
  });

  // Authenticate every socket handshake via JWT
  io.use((socket, next) => {
    const authToken = socket.handshake.auth?.token;
    const header = socket.handshake.headers?.authorization;
    const rawToken =
      typeof authToken === 'string' && authToken.trim()
        ? authToken.trim()
        : typeof header === 'string' && header.startsWith('Bearer ')
          ? header.slice(7).trim()
          : '';

    if (!rawToken) {
      return next(new Error('Unauthorized'));
    }

    try {
      const payload = jwt.verify(rawToken, env.jwtSecret);
      socket.userId = payload.userId;
      return next();
    } catch {
      return next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('join-group', async (groupId) => {
      if (typeof groupId !== 'string' || !mongoose.isValidObjectId(groupId)) {
        return;
      }
      const isMember = await Group.exists({
        _id: groupId,
        members: socket.userId,
      });
      if (isMember) {
        socket.join(groupId);
      }
    });

    socket.on('leave-group', (groupId) => {
      if (typeof groupId === 'string') {
        socket.leave(groupId);
      }
    });
  });

  ioInstance = io;
  return io;
}

export function emitGroupUpdated(groupId) {
  if (!ioInstance || !groupId) return;
  const room = groupId.toString();
  ioInstance.to(room).emit('group-updated', { groupId: room });
}
