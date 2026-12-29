# Accuracy check on public job posts

Checked on 29 December 2026 with real project posts from Freelancer.com's public listing.
This measures how well the built-in rules read a request. The AI suggestions were switched off.
It is **not user testing**: nobody used the screens in this check.

## Result

For each post we checked six topics: what is being made, deadline, pages, features, who supplies
the content, and what counts as finished. The app was right when it gave the same answer as the label:
confirmed (C), unclear (U), missing (M) or not relevant to this kind of work (-).

| Posts | Before | After |
|---|---|---|
| **Final: 9 posts, opened only after the code was frozen** | **27 of 54 (50%)** | **40 of 54 (74%)** |
| Second: 9 posts, unseen at first, then used for fixes | 33 of 54 (61%) | 51 of 54 (94%) |
| Learning: 12 posts, used for fixes | 51 of 72 (71%) | 65 of 72 (90%) |

**74% is the fair number.** The other two are higher because we fixed mistakes found in those posts.
"Before" is commit `7ca2248`. "After" is commit `e7a36b6`.

On the final posts the app marked 21 points as confirmed, and 3 of them were wrong. We fixed those
wrong readings afterwards and did not change the score.

## Limits

- The samples are small, so the numbers are rough.
- An AI assistant (Claude) wrote the labels before seeing the app's answers. They still need a check by a team member.
- Posts for work the app is not made for, such as legal filing, sales or coaching, were left out by hand.
- Posts on this site are often longer and tidier than a chat message.

## Labels

Order: what is being made, deadline, pages, features, content, finished.
We link to the posts and do not copy them, because they belong to the people who wrote them.
Links may stop working when a post is removed.

| Set | Post | Label |
|---|---|---|
| Learning | [40884575](https://www.freelancer.com/projects/40884575) | `C M - - C M` |
| Learning | [40887936](https://www.freelancer.com/projects/40887936) | `C M - C M M` |
| Learning | [40888180](https://www.freelancer.com/projects/40888180) | `C M - - - M` |
| Learning | [40888097](https://www.freelancer.com/projects/40888097) | `C M C C C M` |
| Learning | [40888147](https://www.freelancer.com/projects/40888147) | `C M - C - C` |
| Learning | [40881330](https://www.freelancer.com/projects/40881330) | `C M - - M M` |
| Learning | [40888172](https://www.freelancer.com/projects/40888172) | `C M C C M U` |
| Learning | [40888138](https://www.freelancer.com/projects/40888138) | `C M - C - M` |
| Learning | [40887882](https://www.freelancer.com/projects/40887882) | `C M M C M M` |
| Learning | [40887978](https://www.freelancer.com/projects/40887978) | `C M C C M M` |
| Learning | [40888159](https://www.freelancer.com/projects/40888159) | `C M - - - M` |
| Learning | [40888076](https://www.freelancer.com/projects/40888076) | `C U - - - U` |
| Second | [40888056](https://www.freelancer.com/projects/40888056) | `C M - - - M` |
| Second | [40888075](https://www.freelancer.com/projects/40888075) | `C M M C U M` |
| Second | [40887930](https://www.freelancer.com/projects/40887930) | `C M - - M M` |
| Second | [40883481](https://www.freelancer.com/projects/40883481) | `C M C C M M` |
| Second | [40888116](https://www.freelancer.com/projects/40888116) | `C M - - M M` |
| Second | [40888150](https://www.freelancer.com/projects/40888150) | `C M - - - M` |
| Second | [40888008](https://www.freelancer.com/projects/40888008) | `C M - - C M` |
| Second | [40883343](https://www.freelancer.com/projects/40883343) | `C M - - C M` |
| Second | [40888058](https://www.freelancer.com/projects/40888058) | `C M - - - M` |
| Final | [40887906](https://www.freelancer.com/projects/40887906) | `C U - - C M` |
| Final | [40888035](https://www.freelancer.com/projects/40888035) | `C M - C - M` |
| Final | [40886805](https://www.freelancer.com/projects/40886805) | `C M - C M M` |
| Final | [40887847](https://www.freelancer.com/projects/40887847) | `C M - C - M` |
| Final | [40888026](https://www.freelancer.com/projects/40888026) | `C M - C - M` |
| Final | [40887270](https://www.freelancer.com/projects/40887270) | `C M - - M M` |
| Final | [40887664](https://www.freelancer.com/projects/40887664) | `C M - - - M` |
| Final | [40887273](https://www.freelancer.com/projects/40887273) | `C M - - - M` |
| Final | [40887605](https://www.freelancer.com/projects/40887605) | `C M - C - C` |
