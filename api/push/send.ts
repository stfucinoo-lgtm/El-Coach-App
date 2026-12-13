import {
  handleVercelPushSend,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../../src/server/vercelPushHandlers.ts';

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  await handleVercelPushSend(req, res);
}
