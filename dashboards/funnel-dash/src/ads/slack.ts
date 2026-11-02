// Slack bot (chat.postMessage). `channel` is a channel id (#marketing = C0B5PGH0L2H) or a user id
// (posting to a user id sends a DM from the bot). The bot must be a member of private channels.
export async function postSlack(token: string, channel: string, text: string) {
  const r = await fetch('https://slack.com/api/chat.postMessage', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ channel, text, unfurl_links: false, unfurl_media: false }),
  });
  const d: any = await r.json();
  if (!d.ok) throw new Error(`Slack ${channel}: ${d.error ?? r.status}`);
}
