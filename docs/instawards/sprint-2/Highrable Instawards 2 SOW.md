# **1\. Project & Team Information**

| Project Name:                        | Highrable                                                                                                                                                                                                                                             |
| :----------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Builder / Team Name:**             | SABAC                                                                                                                                                                                                                                                 |
| **Primary Contact (Name \+ Email):** | Christelle Anne Dacapias chrissstellee@gmail.com                                                                                                                                                                                                      |
| **Ambassador Chapter:**              | Philippines                                                                                                                                                                                                                                           |
| **Ambassador Chapter Lead:**         | Nelson Tung Lumbres                                                                                                                                                                                                                                   |
| **Date Submitted:**                  | November 19, 2026                                                                                                                                                                                                                                     |
| **Suggested Sprint Start Date:**     | 7 calendar days after Instawards approval                                                                                                                                                                                                             |
| **Previous Instaward**               | Sprint 1 completed. Work merged through PR \#188 (24 October 2026\) is the baseline: the Soroban escrow, registry and reputation contracts, job posting, chat, work submission, revisions, disputes and passkey sign-in. None of it is claimed again. |
| **Public Repository**                | https\://github.com/Highrable/Highrable-Stellar                                                                                                                                                                                                       |
| **XLM Mainnet Wallet**               | GA2YV6BC3AM3JQ3FBJOM6JWFWUNFS2AEHD5RLGMLXH3OEYOGLTRVSPD6                                                                                                                                                                                              |

# **2\. Instawards Overview & Intent**

## **2.1 Instawards Purpose (for Builder Context)**

Instawards are intended to support short, clearly scoped, execution-focused development work that can be completed and demonstrated within 30 days or less. This SOW defines the specific technical deliverables, success criteria, evidence, and budget for Highrable’s 30-day sprint.

This SOW represents a shared commitment between the Builder and the Ambassador Chapter Lead on what will be delivered, why it matters, and how success will be verified.

# **3\. Problem Statement & Objective**

| Problem Being Addressed         | What specific problem, gap, or blocker is this Instaward intended to solve?                       | Highrable’s current marketplace centers on clients posting jobs, which makes it harder for freelancers to proactively showcase and offer their services. Clients also lack a service-first way to discover freelancers and move from an inquiry to agreed terms and escrow-backed work.                                                                                                                                                                                                                    |
| :------------------------------ | :------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Objective of This Instaward** | In one or two sentences, what will be true at the end of 30 days if this Instaward is successful? | By the end of 30 days, Highrable will let freelancers publish service listings that clients can discover and request, discuss privately, and agree on through a custom offer before funding. The accepted offer will link to a new offer-bound Stellar Testnet escrow, which records the accepted offer and enforces delivery and review deadlines on-chain, for funding, work submission and revisions, and payment release, with confirmed transaction outcomes accurately reflected in the application. |

## **3.1 Project Overview**

Highrable is a blockchain-powered freelance marketplace built on the Stellar network that utilizes Soroban smart contracts to secure milestone-based payments through escrow. By combining decentralized escrow with transparent transaction records, the platform aims to provide a more secure and accountable environment for freelance transactions.

## **3.2 Target Users**

Highrable’s development sprint is focused on the following users:

1. **Clients and employers** who need to fund micro gigs or milestone-based jobs through escrow.
2. **Freelancers** who need assurance that payment is locked before work begins.
3. **Web2 users entering Web3 payments** who need passkey sign-in (from Sprint 1), clear wallet signing and simple transaction flows.
4. **Stellar ecosystem reviewers and developers** who need verifiable testnet evidence, Stellar Expert links, and a clear technical implementation path.

## **3.3 Key Outcomes**

At the completion of the 30-day development sprint, the project aims to deliver a functional service-marketplace path from freelancer listing through client request, accepted offer, escrow-backed work, and payment release.

**Technical Outcomes**

1. Service listings can be created and managed by their freelancer owners and discovered by clients.
2. A “Request this service” action creates an off-chain inquiry and private participant conversation.
3. Freelancers can propose custom offers; clients can accept or decline them, and the accepted offer version is recorded before funding.
4. Each funded service order links its accepted offer to an application escrow record and a Stellar Testnet escrow identifier.
5. Work submission, applicable revisions, funding, and release are integrated with the appropriate off-chain records and on-chain transaction states.
6. Confirmed escrow outcomes are reconciled from Soroban and displayed accurately in the application.

**User Outcomes**

Following implementation, platform users will be able to:

1. Find and review freelancer-authored service listings.
2. Request a service and discuss scope privately with the freelancer.
3. Review and accept a custom offer before the client funds the work.
4. Follow the work through submission, supported revision cycles, and payment release with visible transaction status.

## **3.4 The Gap and Existing Solutions**

Traditional freelance platforms such as Upwork, Fiverr, and Freelancer.com provide marketplace access, but they often charge high or layered fees and keep payment logic highly centralized. Freelancers can lose a significant portion of earnings to platform fees, while clients and freelancers must rely on platform-controlled payment records and dispute systems.

On the other hand, many Web3 freelance platforms introduce crypto-native workflows that are difficult for mainstream freelancers and small business clients to understand. Wallet setup, transaction signing, gas fees, network selection, and crypto terminology can create friction for users who simply want to hire or get paid safely.

Highrable addresses this gap by combining:

- Web2-style usability for freelancers and clients.
- Stellar-powered escrow for payment trust.
- Milestone-based work management for project clarity.
- Passkey sign-in (from Sprint 1\) to reduce wallet-first friction.
- Transaction visibility through Stellar Expert links.
- Clear escrow states that connect user actions with Soroban contract logic.

## **3.5 Why Stellar & Ecosystem Impact**

Freelance work often involves a payment commitment before work begins, review of a submitted deliverable, and a clear release of payment. Stellar and Soroban provide Highrable with an on-chain escrow path whose funding and release transactions can be verified independently from off-chain listing, conversation, and offer records.

For this sprint, Stellar contributes:

- **Soroban escrow integration:** Connect accepted service terms to the configured escrow transaction flow.

- **Verifiable payment activity:** Capture Testnet transaction references for funding and release and compare the contract outcome with the application display.

- **Wallet-based signing:** Keep transaction approval explicit and show pending, failed, uncertain, and confirmed states clearly.

- **Open-source ecosystem value:** Produce reusable marketplace integration work and reviewer-readable evidence for a service-first Stellar application.

The sprint will demonstrate a service-first freelance workflow that connects freelancer listings and accepted custom offers to Testnet-verified escrow transactions.

## **3.6 Existing Approaches**

| Platform       | Primary Focus                                | Key Limitation                                                                                                                                                                        |
| :------------- | :------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Upwork         | Traditional freelance marketplace            | Project Catalog listings are reviewed before publication; Upwork says review can take a few weeks for many freelancers, which may slow the launch or revision of a service listing.   |
| Fiverr         | Gig marketplace                              | Milestone and subscription custom offers are available only in specific categories, so the offer structure depends on category eligibility.                                           |
| Freelancer.com | Project bidding marketplace                  | Its support FAQ currently marks the service-finding feature as under maintenance, so clients may need to rely on project browsing and bidding while service discovery is unavailable. |
| Contra         | Commission-free professional network         | Some portfolio customization, search priority, and analytics features are listed as Contra Pro benefits, so enhanced discovery tools are tier-dependent.                              |
| LaborX         | Web3 freelance marketplace                   | Its crypto-oriented agreement and escrow flow may add wallet or digital-asset setup steps for clients and freelancers who are unfamiliar with crypto payments.                        |
| CryptoTask     | Decentralized freelance marketplace          | Its published payment flow centers on cryptocurrency; clients who prefer conventional card checkout may face extra payment setup.                                                     |
| Highrable      | Stellar-powered freelance escrow marketplace | The initial flow requires a client request and an accepted custom offer before funding; instant package checkout and algorithmic recommendations are outside the planned scope.       |

## **3.7 Validation Scope & Practical Use Cases**

**Validation Scope**

All live transaction validation will use Stellar Testnet after the network and deployed contract identity have been verified; no real user funds or production deployment will be used. The team will record at least five complete service-to-release demonstrations, each with funding and payment-release transaction references. Automated tests will cover the delivered listing, inquiry, offer, authorization, offer-to-escrow association, transaction recovery, and outcome display. Local mocks may support automated tests, but they will not be presented as live Testnet evidence.

**Practical Use Cases**

1. A client discovers a freelancer’s service, requests it, agrees to a custom offer, funds the linked escrow, reviews submitted work, and releases payment.

2. A freelancer revises a proposed offer; the client accepts the current version, and the escrow record references that accepted version.

3. A client requests a revision, the freelancer resubmits work, and the client releases payment after review.

4. An unrelated account attempts to access an inquiry or offer and is rejected; the authorized participants then complete the service workflow.

5. A pending or uncertain Testnet transaction is reconciled against its original reference before the UI displays the confirmed escrow outcome.

6. A freelancer misses the delivery deadline, and the client reclaims the funds on-chain without an administrator.

## **3.8 Sprint Constraints & Targets**

**Sprint Constraints**

- 30-day implementation sprint, starting 7 calendar days after Instawards approval.
- Stellar Testnet only for chain demonstrations; no real user funds or production deployment.
- Four technical roles only: Soroban contract and Testnet verification; Convex backend and authorization; Frontend 1 for listings and discovery; Frontend 2 for inquiries, offers, and participant escrow experience. Every role contributes code or tests in every sprint week.
- The first client action is “Request this service.” A custom offer must be explicitly accepted before funding.
- Listings, inquiries, messages, offers, and work-submission content are off-chain application data. Escrow funding and release are on-chain Testnet transactions.
- Sprint 1 already delivered the Soroban escrow contract (fund_escrow, submit_work, approve_and_release, cancel_escrow, mark_disputed, resolve_dispute), chat, revisions and disputes. These are reused, not rebuilt or billed again. New work is the service listings, inquiries, custom offers and a new offer-bound escrow entry point with delivery and review deadlines.
- No formal third-party smart-contract audit.
- No unrelated wallet, payment-gateway, reputation, native mobile, or multi-chain features.

**Sprint Targets**

At the end of the sprint, the project aims to achieve the following targets:

- Four active role-specific branches.
- Four substantive, attributable, merged pull requests.
- Weekly code or test commits from all four funded engineers.
- At least 20 passing automated tests across relevant layers, with zero required failures.
- At least five complete Stellar Testnet service-to-release demonstrations.
- A funding and release transaction reference for every demonstration.
- Unauthorized inquiry/offer access attempts rejected by backend authorization.
- Accepted-offer identifiers and versions linked to the correct escrow and work records.
- Application escrow outcomes matching the demonstrated Soroban outcomes.
- Reviewer-accessible deployment, technical reports, screenshots, repository links, and a concise demo recording.

### **3.8.1 Demonstration Targets**

These targets measure completion of the new flow in controlled Stellar Testnet demonstrations run by the team.

By the end of the 30-day sprint, Highrable targets:

| Demonstration Target                                    | Target                         |
| :------------------------------------------------------ | :----------------------------- |
| Published service listings available for demonstrations | ≥ 5                            |
| Service inquiries completed with test accounts          | ≥ 5                            |
| Accepted custom offers linked to escrow                 | ≥ 5                            |
| Complete service-to-release Testnet demonstrations      | ≥ 5                            |
| Internal test accounts (team-run)                       | ≥ 3 accounts                   |
| Unauthorized inquiry/offer access attempts rejected     | 100% of defined negative cases |
| Reviewer-accessible deployment                          | Available                      |
| Stellar Testnet validation                              | Completed                      |

These proposed targets will measure implementation, integration, and validation of the service-marketplace workflow.

### **3.8.2 Transaction Targets**

The project validates the relationship between accepted off-chain terms and authoritative on-chain escrow outcomes through controlled Stellar Testnet demonstrations.

| Transaction Target                                             | Target |
| :------------------------------------------------------------- | :----- |
| Demonstrations with accepted offer linked to correct escrow    | 100%   |
| Funding transaction references                                 | ≥ 5    |
| Payment release transaction references                         | ≥ 5    |
| Displayed escrow outcomes matching confirmed contract outcomes | 100%   |
| Duplicate transaction caused by uncertain retry                | 0      |
| Offer or escrow writes accepted from unauthorized actors       | 0      |
| Required automated test failures                               | 0      |

Successful completion of these targets verifies that accepted offers, escrow records, and demonstrated payment outcomes remain consistent.

## **3.9 How it Works**

Freelancer creates and publishes a service listing  
↓  
Client discovers the service and selects “Request this service”  
↓  
Highrable creates an off-chain inquiry and private conversation for the client and freelancer  
↓  
Client and freelancer discuss the scope; freelancer proposes or revises a custom offer  
↓  
Client accepts the current custom offer version  
↓  
Highrable records the accepted offer and creates or references an off-chain escrow record linked to it  
↓  
Client funds the escrow through the Stellar Testnet payment flow  
↓  
Escrow funding is confirmed on-chain and synced to Highrable’s off-chain records  
↓  
Freelancer submits completed work through the platform  
↓  
Client reviews the submitted work and may approve it, request a revision, or use a compatible existing cancellation or dispute path if available

**If approved:**  
Soroban escrow logic releases payment to the freelancer  
↓  
The confirmed transaction status and Stellar Expert link are displayed for verification

**If a revision is requested:**  
The freelancer revises and resubmits the work through the platform  
↓  
The client reviews the resubmitted work

**If cancelled:**  
Where the verified existing escrow flow supports cancellation, the contract processes the outcome according to its rules  
↓  
The confirmed transaction status and explorer link are displayed for verification

**If disputed:**  
If the existing dispute flow is verified as compatible with the service-linked escrow, the case follows that flow; this sprint does not add dispute-management features  
↓  
Escrow funds remain subject to the contract’s dispute state until an authorized on-chain outcome is confirmed  
↓  
The confirmed transaction status and explorer link are displayed for verification

Listings, inquiries, conversations, offers, and work-submission content are off-chain. Escrow funding and payment release are on-chain. Application records link the accepted offer and work to the escrow but do not replace Soroban as the source of truth for funds or confirmed settlement status. Cancellation and dispute paths are integration candidates only and must be verified before being demonstrated as part of this service flow.

## **3.10 Technical Milestones**

The development of the Service Listing Module will be completed through a structured 30-day implementation sprint. Each milestone focuses on a major engineering activity required to deliver a fully functional and integrated module.

| Milestone                                      | Description                                                                                                                                                                                                                 |
| :--------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Milestone 1 – Baseline and flow contract       | Review candidate modules; define listing, inquiry, offer, acceptance, authorization, and offer-to-escrow relationships. Verify Testnet deployment identity before live claims.                                              |
| Milestone 2 – Listings, discovery, and inquiry | Implement freelancer listing management, client discovery, “Request this service,” and private participant-scoped inquiries.                                                                                                |
| Milestone 3 – Offers and acceptance            | Implement custom offer proposal/revision, client accept/decline, accepted-version tracking, and acceptance-before-funding guards.                                                                                           |
| Milestone 4 – Offer-bound escrow and deadlines | Add the offer-bound escrow entry point with delivery and review deadlines; link accepted offers to it; wire the existing funding, submission, revision and release steps; reconcile outcomes; tests and reviewer materials. |

### Deliverable 1 implementation snapshot and sprint impact — 19 December 2026

The reviewed repository snapshot (`014714e166405e9c9a1040d3a1c6cb2b414ff50e`) contains the C01–C20 implementation and regression-test files for freelancer listing creation, editing, publication and unpublication; public discovery and detail; and the verified request-to-inquiry handoff. A request persists or reuses an `open` inquiry and confirms its saved ID without funding escrow. The implementation review is documented in [Highrable Instawards Sprint 2 — Deliverable 1 Implementation Review](Highrable-Instawards-Sprint2-Deliverable-1-Implementation-Review.md).

Deliverable 1 establishes the sprint's service-first marketplace entry point and gives later work a stable listing ID, inquiry ID, and client/freelancer association. It delivers the listing, discovery, and request portion of Milestone 2 and provides Deliverable 2 a durable inquiry to connect to private discussion. Deliverable 3 can use that inquiry context for custom offers and accepted-version history; Deliverable 4 can link an accepted offer to the offer-bound escrow and work lifecycle. The implementation stops at inquiry persistence: private conversation linkage, offer proposal and acceptance, escrow, funding, work, and confirmed payment outcomes remain subsequent sprint work. Deliverable 1 alone does not establish the SOW's full service-to-release objective or Testnet demonstration targets.

The commit range includes regression-test source, but those suites and live Testnet demonstrations were not run as part of this documentation review. Record their results and reviewer evidence separately before marking the SOW evidence checklist complete.

### Deliverable 2 implementation snapshot and sprint impact — 25 December 2026

**Milestone 2 now connects service discovery to private discussion.** Deliverable 1 saved an open inquiry when a client requested a listing. Deliverable 2 creates or reuses the inquiry and its private conversation in one Convex mutation. The client can follow **Open private discussion** from the confirmation. Both participants can return through **Messages → Clients**, even after the freelancer unpublishes the listing.

The backend verifies the signed wallet or passkey session against the stored client and freelancer on inquiry and chat operations. An unrelated account receives no discussion content, inbox preview or unread entry. The participants can exchange text and replies. Either can close an open inquiry, which locks the thread and keeps the history readable. A repeat request for the same published listing returns the original inquiry, including its closed state.

**Velo Gas Station before and after.** Highrable already supported optional Testnet fee sponsorship for eligible external-wallet Soroban calls through `@carts1024/velo-sdk` version `0.1.0-alpha.4`. The reviewed code retains the same SDK, eligibility checks, submission and recovery paths. Inquiry actions use Convex without calling Velo or initiating a Stellar transaction. The local C20 regression verified that the complete escrow and transaction records stayed identical throughout the discussion with each participant using an external wallet in one scenario and a passkey in the other.

**Impact on the rest of Sprint 2.** Deliverable 3 can use the stable inquiry ID and verified participants to associate a custom offer with the discussion. The schema reserves `offer_sent` and `accepted` for that work. Chat messages leave the inquiry status unchanged. The client must explicitly accept a specific offer version before Deliverable 4 can link its hash and deadlines to an escrow, fund the work and reconcile payment outcomes. The five Testnet service-to-release demonstrations and their transaction references remain full-sprint targets.

The [Deliverable 2 implementation review](Highrable-Instawards-Sprint2-Deliverable-2-Implementation-Review.md) covers `4240b2d` through `9eca051`, including the C01–C20 commit ledger, Velo comparison and reviewer walkthrough. At that head, **679 backend tests and 931 web tests passed locally**. The focused inquiry runs passed 57 backend and 17 web tests within those totals. Section 6.1 still requires the participant screenshots or recording and the unrelated-account walkthrough alongside the authorization results.

## **3.11 Security Considerations**

Security is important because the service flow combines private off-chain discussions and offers with wallet-authorized escrow transactions. The following controls are proposed for implementation and verification:

| Risk                                                     | Mitigation/Security Control                                                                                                                                             |
| :------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unauthorized inquiry, message, offer, or work access     | Enforce participant authorization in trusted backend reads and writes; frontend visibility is not an authorization boundary.                                            |
| Client funds an unaccepted or stale offer                | Validate client acceptance of the current offer version before enabling or processing escrow creation.                                                                  |
| Offer linked to the wrong escrow or participant          | Validate listing, inquiry, client, freelancer, accepted offer/version, escrow, asset, and amount relationships before writes and transactions.                          |
| Duplicate escrow or offer acceptance                     | Use idempotent operation identifiers and enforce a single valid active association for the accepted offer unless an explicitly reviewed product rule permits otherwise. |
| Wrong network or contract                                | Validate configured Stellar Testnet, contract ID, escrow ID, and deployment identity before live transactions and evidence claims.                                      |
| Duplicate transaction after uncertain submission         | Persist transaction identity and reconcile the original hash and contract state before allowing a new attempt.                                                          |
| Application displays an unconfirmed or incorrect outcome | Treat confirmed Soroban state as authoritative; distinguish pending, failed, uncertain, and confirmed states in the UI.                                                 |
| Attachment or work-file exposure                         | Validate attachment ownership and association with the authorized inquiry or work item before retrieval.                                                                |
| Offer or transaction data is changed without trace       | Preserve accepted offer version, actor, timestamps, state transitions, and transaction references in application records.                                               |

These security measures help ensure that service listing remains transparent, reliable, and resistant to unauthorized modification while maintaining consistency with Highrable's existing escrow infrastructure.

# **4\. Scope of Work (30-Day Deliverables)**

## **4.1 In-Scope Deliverables**

| Deliverable                                               | Description (What will be built or produced?)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Why this matters                                                                                                                                                    |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1\. Service Listings and Discovery                        | Freelancer listing creation, editing, publishing and unpublishing; client search, filters, and listing details; clear “Request this service” entry point. Enforce listing ownership and visibility.                                                                                                                                                                                                                                                                                                                                                                                                                                             | Lets freelancers proactively offer services and gives clients a service-first way to find them.                                                                     |
| 2\. Inquiries and Private Discussion                      | Create an off-chain inquiry from a service request, with inquiry states (open, offer sent, accepted, closed), and open a private thread for it using the existing Sprint 1 chat. Enforce participant-scoped reads and writes on the new inquiry records.                                                                                                                                                                                                                                                                                                                                                                                        | Gives both participants a private place to clarify scope without treating messages as accepted terms.                                                               |
| 3\. Custom Offers and Client Acceptance                   | Support custom offer proposal, revision, accept/decline, and accepted-version history. Require explicit client acceptance before funding and preserve the offer/version identity for downstream records.                                                                                                                                                                                                                                                                                                                                                                                                                                        | Makes scope and payment terms explicit before funds are committed.                                                                                                  |
| 4\. Offer-Bound Escrow with Delivery and Review Deadlines | Add a new escrow entry point that stores a hash of the accepted offer version, a delivery deadline and a review window when the escrow is created. Add two new contract paths: the client can reclaim funds if no work is submitted by the delivery deadline, and the freelancer can claim payment if the client neither approves nor disputes within the review window. Link each accepted offer to its escrow, reuse the existing funding, submission, revision and release functions, and reconcile confirmed outcomes into the application. The new contract version is deployed alongside the current one; existing escrows are unchanged. | Puts the agreed offer and its deadlines on-chain, so neither side can be left waiting indefinitely and the funded escrow can be checked against the accepted terms. |
| **Out-of-Scope (Explicitly Not Included)**                |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |                                                                                                                                                                     |
|                                                           | Production deployment, mainnet transactions, or settlement with real user funds. Formal third-party smart-contract audit. Automated judgment of submitted work or disputes. New dispute-management features beyond safe compatibility with existing work and escrow records. General replacement of the client-posted job marketplace. New wallet, payment-gateway, reputation, recommendation, native mobile, or multi-chain features. Long-term operations and non-engineering activities. Pre-approval work submitted as completion evidence.                                                                                                |                                                                                                                                                                     |

## **4.2 Deliverable-Aligned Budget Request**

| Requested Budget Amount | Rationale for Budget Request                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **\$5,000.00**          | This technical-only budget is payment for the four engineers only. It covers their planned implementation, integration, testing, bug fixing, and evidence preparation for the 30-day service-marketplace sprint. No funds are requested for infrastructure, hosting, or other expenses. **Soroban Smart Contract Engineer — \$1,500**. Budgeted for 60 engineering hours over the 30-day sprint, averaging 15 hours per week at a planning rate of \$25 per hour, for a total of \$1,500. Time covers the new offer-bound escrow entry point (accepted-offer hash, delivery deadline and review window), the deadline-refund and review-timeout release paths, authorization and state checks, Rust tests, Testnet deployment of the new contract version and application integration. Existing escrow functions are reused unchanged. **Convex Backend Engineer — \$1,500**. Budgeted for 60 engineering hours, averaging 15 hours per week at \$25 per hour, for a total of \$1,500. Work includes service-listing, inquiry, and custom-offer data models; participant authorization; accepted-offer-to-escrow association; transaction status synchronization; audit history; automated testing; and backend integration. **Frontend Engineer 1 — \$1,000**. Budgeted for 40 engineering hours, averaging 10 hours per week at \$25 per hour, for a total of \$1,000. Hours cover freelancer listing creation and management, client service discovery and search, listing details, the “Request this service” entry point, frontend testing, and integration with the backend. **Frontend Engineer 2 —** **\$1,000**. Budgeted for 40 engineering hours, averaging 10 hours per week at \$25 per hour, for a total of \$1,000. Work includes private inquiry and conversation surfaces, custom offer proposal and acceptance, participant-facing escrow and work status, transaction feedback, frontend testing, and integration. **Total:** 200 engineering hours and **\$5,000**. The Soroban Smart Contract Engineer and Convex Backend Engineer are each allocated 60 hours; each frontend engineer is allocated 40 hours. Every funded engineer must contribute substantive code or tests in each sprint week and provide branch, weekly commit, pull-request, test, and merge evidence. The \$25 per hour figure is a planning rate and is not an invoiced-timesheet requirement unless Instawards requests timesheets. |

# **5\. 30-Day Execution Plan & Timeline**

## **5.1 Weekly Breakdown**

|  Week  | Planned Work                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Expected Output                                                                                                                                                                                                     |
| :----: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Week 1 | Soroban engineer verifies the escrow transaction/deployment boundary and adds or updates focused contract fixtures. Backend engineer defines listing, inquiry, offer, and escrow relationships and authorization contracts. Frontend 1 maps listing/discovery states and implements an initial listing slice or tests. Frontend 2 maps inquiry, offer, and wallet states and implements an initial interaction slice or tests. All four review candidate modules and freeze interfaces. | Source-to-scope gap list, agreed flow/API contract, initial implementation and test commits from all roles, Testnet identity recorded before live claims.                                                           |
| Week 2 | Backend and Frontend 1 implement service listing management and discovery. Backend and Frontend 2 implement inquiry creation and private conversation integration. Soroban engineer adds or updates transaction compatibility fixtures and tests. Each role contributes code or tests and reviews the cross-layer handoff.                                                                                                                                                              | Listing create/manage, search/filter, detail, “Request this service,” and private inquiry path; ownership/privacy tests and screenshots.                                                                            |
| Week 3 | Backend engineer implements offer/version records, access checks, accepted-offer invariants, and escrow association. Frontend 2 builds offer proposal and client acceptance; Frontend 1 completes listing-to-inquiry navigation and related tests. Soroban engineer adds the offer-bound escrow entry point (accepted-offer hash, delivery deadline, review window) with Rust tests.                                                                                                    | Private inquiry and offer flow; accepted offer/version is traceable and funding is blocked until acceptance; unauthorized access evidence.                                                                          |
| Week 4 | All roles integrate accepted offers with Testnet funding, work submission, applicable revisions, and release. Soroban engineer adds the deadline-refund and review-timeout release paths, deploys the new contract version to Testnet and verifies contract outcomes; backend engineer reconciles records; both frontend engineers complete participant flows and outcome display. Run the relevant suites, capture five demonstrations, and prepare the reviewer package.              | At least five complete Testnet demonstrations; funding and release references for each; at least 20 relevant passing automated tests; reviewer-accessible demo, screenshots, repo/PR links, and verification guide. |

# **6\. Evidence of Completion (Required)**

**Important guidance:** Evidence should be clear, verifiable, and easy to review by the Ambassador Chapter Lead **with minimal technical expertise**.

## **6.1 Planned Evidence to Be Submitted**

| Deliverable                                                          | Evidence Type (link, repo, demo, screenshot, doc, tx hash, etc.)                                                                                            | Description                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Deliverable 1: Service Listings and Discovery                        | Screenshots; repository and merged PR links; relevant automated test output.                                                                                | Open a published service listing, search or filter for it, review the detail page, and confirm “Request this service” starts an inquiry without funding escrow.                                                                                                                                                                                                          |
| Deliverable 2: Inquiries and Private Discussion                      | Client/freelancer screenshots or short recording; repository/PR links; authorization test output.                                                           | Review both participants’ views, then attempt access as an unrelated account and confirm the backend rejects the read or write.                                                                                                                                                                                                                                          |
| Deliverable 3: Custom Offers and Client Acceptance                   | Offer workflow screenshots/recording; offer ID and accepted version from a demo; repository/PR links; test output.                                          | Verify that the accepted version contains the agreed terms and that a declined, stale, or changed-after-acceptance offer cannot authorize funding.                                                                                                                                                                                                                       |
| Deliverable 4: Offer-Bound Escrow with Delivery and Review Deadlines | Completed demo records; funding/release Testnet transaction references; application and contract escrow IDs; submission/revision evidence; source/PR links. | Follow the funding and release references on the declared Testnet explorer, compare contract outcomes with the application display, and confirm the accepted offer hash stored in the escrow matches the accepted version. Also show a refund claimed after a missed delivery deadline and a payment claimed after the review window, each with its Testnet transaction. |

## **6.2 Evidence Verification Checklist (For Ambassador Use)**

For each deliverable, the Ambassador Chapter Lead will assess whether evidence is present and sufficient.

| Deliverable   | Evidence Present | Evidence Partial | Evidence Missing | Comments |
| ------------- | :--------------: | :--------------: | :--------------: | -------- |
| Deliverable 1 |        ☐         |        ☐         |        ☐         |          |
| Deliverable 2 |        ☐         |        ☐         |        ☐         |          |
| Deliverable 3 |        ☐         |        ☐         |        ☐         |          |
| Deliverable 4 |        ☐         |        ☐         |        ☐         |          |

## **6.3 Success Metrics**

| Metric                                                                     | Target                |
| -------------------------------------------------------------------------- | --------------------- |
| Planned technical engineering effort                                       | 200 hours             |
| Sprint weeks with substantive code or test commits from all four engineers | 4 of 4                |
| Active role-specific branches                                              | 4                     |
| Attributable substantive pull requests merged                              | 4                     |
| Soroban tests for the new escrow entry point and deadline paths            | At least 5            |
| Convex backend tests relevant to the flow                                  | At least 8            |
| Listing, inquiry, and offer interface tests                                | At least 4            |
| Cross-layer integration and transaction-outcome tests                      | At least 3            |
| Total relevant automated tests                                             | At least 20           |
| Required automated test failures                                           | 0                     |
| Complete service-to-release Stellar Testnet demonstrations                 | At least 5            |
| Funding transaction references submitted                                   | At least 5            |
| Payment release transaction references submitted                           | At least 5            |
| Accepted offers linked to their demonstrated escrow and work records       | 100%                  |
| Unauthorized inquiry/offer access negative cases rejected                  | 100% of defined cases |
| Demonstrated application outcomes matching confirmed Soroban outcomes      | 100%                  |
| Reviewer deployment, technical reports, and demo video                     | Submitted             |

# **7\. Next-Step Alignment**

## **7.1 Anticipated Next Step After Completion**

After this Instaward, the most likely next step is:

- Apply to SCF Build Award
- Continue development independently
- Apply for a follow-on Instaward (if eligible)
- Seek other ecosystem support
- Other:

# **8\. Instawards Constraints Acknowledgement**

By submitting this SOW, the Builder acknowledges:

- This scope will be completed within **30 days or less**.
- Instawards support execution, not open-ended exploration.
- A project may receive **no more than two follow-on Instawards**.
- Each Instaward is capped at **\$5,000**.
- Total Instawards funding may not exceed **\$15,000**.

# **9\. Submission Confirmation**

Once finalized, this Statement of Work will be submitted by the Ambassador Chapter Lead via the Instawards Airtable submission form for review and approval.
