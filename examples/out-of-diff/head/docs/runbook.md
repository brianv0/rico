# Payments service runbook

This runbook is for whoever is on call for the payments service. Read it once before your first shift, and keep it open during an incident.

## Before your shift

Check that you can sign in to the dashboard, the log search and the paging tool. Ask the previous on-call person for anything still open: a half-finished incident is easier to hand over in a sentence than to rediscover at 3 a.m.

Make sure your laptop is charged and that the VPN client is up to date. The VPN has refused old clients twice this year, both times in the middle of an incident.

## Paging

A page means a customer-facing problem, or one that will become customer-facing within the hour. Acknowledge every page within five minutes, even if all you can say is that you are looking.

If you cannot handle a page, say so in the incident channel and page the secondary. Nobody is expected to fix everything alone.

## Triage

Start with the dashboard's top row: error rate, latency and the queue depth of the settlement worker. Most incidents show up in one of the three before anything else.

If the error rate is up, open the log search with the saved query "payments 5xx" and group by endpoint. One endpoint failing points at a bad deploy; all of them failing points at a dependency.

If latency is up but errors are not, look at the database dashboard. Slow queries usually come from a missing index after a migration, or from a batch job that started at the wrong time.

If the queue depth is growing, the settlement worker is behind. It catches up on its own after small spikes; a queue that grows for more than fifteen minutes needs a second worker.

## Rolling back

Roll back first and investigate second. A rollback takes about four minutes. It is safe for every release that did not change the database schema, and for releases whose migrations only added columns or tables.

To roll back, run the deploy tool with the previous release tag. The tool refuses a rollback across a schema change and says which migration is in the way.

## Talking to people

Post an update in the incident channel every thirty minutes, even when nothing has changed. Silence reads as "nobody is working on it".

Customer support needs one sentence they can repeat. Write it for them: what is broken, who is affected, and when the next update will come.

## After the incident

Write a short timeline while it is fresh: when it started, when it was noticed, what was tried and what worked. Do it the same day; by the next morning half the details are gone.

Book a review within a week. The review is about the system and the process, never about who pressed which button.

## Contacts

The database team owns the primary and the replicas. The platform team owns the deploy tool and the VPN. The payments team owns everything else in this runbook.
