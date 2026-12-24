// `missed`: how many pings in a row a connection left unanswered (server/net.js).
import 'ws';
declare module 'ws' { interface WebSocket { missed?: number } }
