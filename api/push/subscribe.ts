import {
  handleVercelPushSubscribe,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../../src/server/vercelPushHandlers.ts';

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  await handleVercelPushSubscribe(req, res);
}
