import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('gameshow', {
	cameraStatus: (status: string) => ipcRenderer.send('camera-status', status),
});
