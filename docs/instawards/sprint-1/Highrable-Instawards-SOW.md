# **1\. Project & Team Information**

&nbsp;

| Project Name:&nbsp;                        | Highrable&nbsp;                                                                                   |
| :----------------------------------------- | :------------------------------------------------------------------------------------------------ |
| **Builder / Team Name:**&nbsp;             | SABAC                                                                                             |
| **Primary Contact (Name \+ Email):**&nbsp; | Christelle Anne Dacapias [chrissstellee@gmail.com](mailto:chrissstellee@gmail.com)                |
| **Ambassador Chapter:**&nbsp;              | Philippines                                                                                       |
| **Ambassador Chapter Lead:**               | Nelson Tung Lumbres                                                                               |
| **Date Submitted:**&nbsp;                  | July 27, 2026                                                                                     |
| **Suggested Sprint Start Date:**           | 7 calendar days after Instawards approval                                                         |
| **Public Repository**                      | [https\://github.com/Carts1024/Highrable-Stellar](https://github.com/Carts1024/Highrable-Stellar) |
| **XLM Mainnet Wallet**                     | GDIXHECIHT6KCWFT7K4H2NIEZCILGAUTE6IXSHPJ6EYCUWMXK6AURV2M                                          |

&nbsp;

# **2\. Instawards Overview & Intent**

&nbsp;

## **2.1 Instawards Purpose (for Builder Context)**

Instawards are intended to support short, clearly scoped, execution-focused development work that can be completed and demonstrated within 30 days or less. This SOW defines the specific technical deliverables, success criteria, evidence, and budget for Velo’s 30-day sprint.

This SOW represents a shared commitment between the Builder and the Ambassador Chapter Lead on what will be delivered, why it matters, and how success will be verified.

&nbsp;

# **3\. Problem Statement & Objective**

&nbsp;

| Problem Being Addressed                                                                                                                                 | What specific problem, gap, or blocker is this Instaward intended to solve?                       | Highrable currently provides an escrow-based workflow for blockchain transactions. While the existing escrow implementation supports payment processing and state transitions, it lacks a dedicated dispute management mechanism that allows disagreements between participants to be tracked, reviewed, and resolved through a structured workflow. Without a dispute management module, disagreements cannot be handled consistently. Disputes must currently be managed manually or outside the platform, resulting in limited traceability, inconsistent resolution procedures, and reduced reliability of escrow state management. The absence of standardized dispute handling also increases the complexity of maintaining correct escrow state transitions and makes it more difficult to validate transaction histories during testing. This sprint addresses these limitations by developing a dedicated dispute management module that integrates directly with the existing escrow system while maintaining secure state transitions and role-based authorization. |
| :------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Objective of This Instaward**                                                                                                                         | In one or two sentences, what will be true at the end of 30 days if this Instaward is successful? | By the end of 30 days, four Highrable engineers will deliver the Dispute Management Feature across Soroban, Convex, participant-facing interfaces, and administrator review and settlement interfaces. Completion will be demonstrated through four attributable merged pull requests, at least 20 passing automated tests, at least five complete Stellar Testnet dispute lifecycles, and at least five Stellar Expert transaction links.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Example prompts for builders: What is currently preventing progress? What is unclear, missing, or unbuilt today? Why is this problem worth solving now? |                                                                                                   |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

&nbsp;

## **3.1 Project Overview**

Highrable is a blockchain-powered freelance marketplace built on the Stellar network that utilizes Soroban smart contracts to secure milestone-based payments through escrow. By combining decentralized escrow with transparent transaction records, the platform aims to provide a more secure and accountable environment for freelance transactions.

&nbsp;

## **3.2 Target Users**

Highrable’s development sprint is focused on the following users:

1. **Clients and employers** who need to fund micro gigs or milestone-based jobs through escrow.
2. **Freelancers** who need assurance that payment is locked before work begins.
3. Platform administrators or dispute reviewers who need clear escrow states, dispute evidence, and transaction records.
4. **Web2 users entering Web3 payments** who need passkey-supported onboarding, wallet readiness checks, and simplified transaction flows.
5. **Stellar ecosystem reviewers and developers** who need verifiable testnet evidence, Stellar Expert links, and a clear technical implementation path.

&nbsp;

## **3.3 Key Outcomes**

At the completion of the 30-day development sprint, the project will deliver a fully functional Dispute Management Module integrated with Highrable's existing escrow infrastructure. The implementation will strengthen the platform's escrow workflow by introducing a structured, transparent, and auditable process for handling disputes while maintaining synchronization with escrow transaction states.

**Technical Outcomes**

1. Implement Soroban mark_disputed and administrator-controlled resolve_dispute operations.
2. Validate client refund, freelancer payout, and split settlement from 0 to 10,000 basis points.
3. Implement Convex dispute and dispute-event records, authorization, evidence association, lifecycle functions, audit history, notifications, retry, and Soroban synchronization.
4. Implement participant interfaces for case creation, evidence, responses, timelines, status, transaction links, and recoverable failure states.
5. Implement protected administrator interfaces for case review, evidence review, status changes, resolution selection, Soroban execution, retry, and settlement confirmation.
6. Support application states open, under_review, awaiting_client_response, awaiting_freelancer_response, resolved_client, resolved_freelancer, split_resolution, and cancelled .
7. Support on-chain marking states not_marked, marking, marked, and mark_failed.
8. Record actor, role, timestamp, previous state, new state, evidence action, and transaction reference in the dispute history.
9. Complete at least 20 automated tests with zero required failures.
10. Complete at least five full dispute lifecycles on Stellar Testnet.

&nbsp;

**User Outcomes**

Following implementation, platform users will be able to:

1. Eligible clients and freelancers can open disputes for funded or submitted escrows.
2. Both parties can add authorized evidence and responses.
3. Unrelated wallets cannot read protected evidence or mutate a dispute.
4. Authorized administrators can review cases and select client, freelancer, or split outcomes.
5. Users can see pending, successful, failed, retryable, and resolved transaction states.
6. Final settlement transactions are linked to Stellar Expert.

&nbsp;

## **3.4 The Gap and Existing Solutions**&nbsp;

Traditional freelance platforms such as Upwork, Fiverr, and Freelancer.com provide marketplace access, but they often charge high or layered fees and keep payment logic highly centralized. Freelancers can lose a significant portion of earnings to platform fees, while clients and freelancers must rely on platform-controlled payment records and dispute systems.

On the other hand, many Web3 freelance platforms introduce crypto-native workflows that are difficult for mainstream freelancers and small business clients to understand. Wallet setup, transaction signing, gas fees, network selection, and crypto terminology can create friction for users who simply want to hire or get paid safely.

Highrable addresses this gap by combining:

- Web2-style usability for freelancers and clients.
- Stellar-powered escrow for payment trust.
- Milestone-based work management for project clarity.
- Passkey-supported onboarding to reduce wallet-first friction.
- Transaction visibility through Stellar Expert links.
- Clear escrow states that connect user actions with Soroban contract logic.

&nbsp;

## **3.5 Why Stellar & Ecosystem Impact**

Highrable uses Stellar because freelance marketplaces are payment-intensive. Freelance work requires secure deposits, milestone-based releases, refunds, payment visibility, and cross-border settlement possibilities. Stellar is well suited for this because it is designed for fast, low-cost, payment-oriented blockchain activity.

Highrable uses Stellar and Soroban to support the following:

- **Soroban smart contract escrow:** Funds can be locked, released, paused, refunded, or resolved based on defined contract states.
- **Milestone-based payment logic:** Freelance work can be divided into clear deliverables and payment checkpoints.
- **Payment transparency:** Escrow funding and payment release actions can be linked to transaction references.
- **Passkey-supported onboarding:** Users can access Web3-supported payments with less wallet-first friction.
- **Gas-sponsored UX readiness:** Users can experience escrow actions as simple product actions, such as “fund milestone” or “release payment,” instead of dealing with confusing gas or transaction setup issues.
- **Future asset flexibility:** Stellar Path Payments can support future multi-asset payment routing once production requirements are ready.

The expected ecosystem impact is a real-world Stellar use case for freelance work, milestone payments, and escrow-backed digital labor. The sprint will produce open-source code, Testnet activity, contract and application tests, and reviewer-verifiable settlement evidence.

&nbsp;

## **3.6 Existing Approaches**

| Platform       | Primary Focus                                | Key Limitation                                                                                                                                                     |
| :------------- | :------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Upwork         | Traditional freelance marketplace            | High and variable fees; centralized payment and dispute process                                                                                                    |
| Fiverr         | Gig marketplace                              | High seller deductions and buyer service fees; centralized dispute handling with limited workflow visibility                                                       |
| Freelancer.com | Project bidding marketplace                  | Competitive bidding environment and platform-controlled payment rails                                                                                              |
| Contra         | Commission-free professional network         | Less focused on blockchain escrow and Stellar-native payment transparency                                                                                          |
| LaborX         | Web3 freelance marketplace                   | More crypto-native user experience may be harder for mainstream users; limited integration between dispute management and escrow state transitions&nbsp;           |
| CryptoTask     | Decentralized freelance marketplace          | Lower fees but limited mainstream familiarity; basic dispute management and evidence handling capabilities                                                         |
| Highrable      | Stellar-powered freelance escrow marketplace | Requires an integrated dispute workflow for protected evidence, administrator-controlled resolution, failure recovery, and reviewer-verifiable Soroban settlement. |

&nbsp;

## **3.7 Validation Scope & Practical Use Cases**

**Validation Scope**&nbsp;

All validation will use Stellar Testnet. The sprint validates dispute creation, protected evidence, participant responses, authorization, administrator review, on-chain marking, client/freelancer/split settlement, failure recording, retry, and synchronization across dispute, escrow, milestone, transaction, notification, and audit records.

&nbsp;

**Practical Use Cases**

1. **Client dispute:** A client opens a case, adds evidence, and receives a full refund after administrator resolution.
2. **Freelancer dispute:** A freelancer opens or responds to a case and receives full payment after administrator resolution.
3. **Split resolution:** An administrator assigns a valid freelancer share in basis points, and Soroban distributes the escrow accordingly.
4. **Unauthorized access:** An unrelated wallet is denied protected case information and all dispute mutations.
5. **Failure recovery:** A failed marking or synchronization attempt is recorded and retried without duplicating the case or settlement.

&nbsp;

## **3.8 Sprint Constraints & Targets**&nbsp;

**Sprint Constraints**

- 30-day implementation sprint.
- Stellar Testnet only.
- Grant-funded work begins only after approval.
- Four technical roles only; every role contributes code or tests in every week.
- No production deployment involving real user funds.
- No formal third-party smart-contract audit.
- No automated judgment of dispute evidence.
- No unrelated marketplace, wallet, payment-gateway, reputation, mobile, or multi-chain features.
- No non-engineering budget lines.

&nbsp;

**Sprint Targets**

At the end of the sprint, the project aims to achieve the following targets:

- Four active role-specific branches.
- Four substantive, attributable, merged pull requests.
- Weekly code or test commits from all four funded engineers.
- At least 20 passing automated tests.
- At least five complete Stellar Testnet dispute lifecycles.
- Client, freelancer, and split financial outcomes demonstrated.
- Unauthorized participant and administrator cases demonstrated.
- At least five Stellar Expert transaction links.
- Reviewer-accessible deployment, technical reports, screenshots, and demo video.

&nbsp;

### **3.8.1 Adoption Targets**

Highrable’s adoption targets measure technical usability, internal validation, and reviewer-verifiable delivery.

By the end of the 30-day sprint, Highrable targets:

| Adoption Target                            | Target             |
| :----------------------------------------- | :----------------- |
| Successful dispute submissions             | ≥ 5 demonstrations |
| Successful evidence uploads                | ≥ 5 demonstrations |
| Administrative dispute reviews completed   | ≥ 5                |
| Successful dispute resolutions             | ≥ 5                |
| End-to-end dispute workflow demonstrations | ≥ 5                |
| Internal validation users                  | ≥ 3 users          |
| Reviewer-accessible deployment             | Available          |
| Stellar Testnet validation                 | Completed          |

These targets demonstrate that the Dispute Management Module has been successfully implemented, integrated, and validated for reviewer evaluation.&nbsp;

&nbsp;

### **3.8.2 Transaction Targets**

The project validates the interaction between dispute records and escrow transactions through controlled testing within Stellar Testnet.

| Transaction Target                                | Target    |
| :------------------------------------------------ | :-------- |
| Dispute creation requests processed successfully  | ≥ 95%     |
| Evidence upload requests processed successfully   | ≥ 95%     |
| Dispute status transitions completed successfully | 100%      |
| Administrative resolution transactions            | ≥ 5       |
| Escrow synchronization accuracy                   | 100%      |
| Backend API success rate                          | ≥ 95%     |
| Frontend-backend integration tests passed         | 100%      |
| Stellar Testnet transaction references generated  | Available |

Successful completion of these targets verifies that dispute workflows function correctly while maintaining consistency between dispute records and escrow transaction states.

&nbsp;

## **3.9 How it Works**

&nbsp;Client creates a micro gig or milestone-based job  
&nbsp;↓  
&nbsp;Client and freelancer agree on the project scope, milestones, and payment terms  
&nbsp;↓  
&nbsp;Highrable generates an editable contract, or the parties upload an agreed contract  
&nbsp;↓  
&nbsp;Highrable creates or references an escrow record  
&nbsp;↓  
&nbsp;Client funds the escrow through a Stellar-supported payment flow  
&nbsp;↓  
&nbsp;Escrow status updates on-chain and syncs with Highrable’s off-chain records  
&nbsp;↓  
&nbsp;Freelancer submits completed work through the platform  
&nbsp;↓  
&nbsp;Client reviews the submitted work  
&nbsp;↓  
&nbsp;Client may approve, request a revision, cancel, or open a dispute  
&nbsp;↓

**If approved:**  
&nbsp;&nbsp;&nbsp;&nbsp;Soroban escrow logic releases payment to the freelancer  
&nbsp;&nbsp;↓  
&nbsp;Transaction status and Stellar Expert links are displayed for verification  
&nbsp;&nbsp;↓  
&nbsp;&nbsp;Upon completion, both the client and freelancer may leave a review

**If revision is requested:**  
&nbsp;&nbsp;Freelancer revises and resubmits the work through the platform  
&nbsp;&nbsp;↓  
&nbsp;&nbsp;Client reviews the submitted work again

**If cancelled:**  
&nbsp;&nbsp;Escrow logic processes a refund according to the agreed rules  
&nbsp;&nbsp;↓  
&nbsp;&nbsp;Transaction status and Stellar Expert links are displayed for verification  
&nbsp;&nbsp;↓  
&nbsp;&nbsp;Upon completion, both the client and freelancer may leave a review

**If disputed:**  
&nbsp;&nbsp;Funds remain paused until the dispute is resolved  
&nbsp;&nbsp;↓  
&nbsp;&nbsp;If resolved in favor of release, Soroban escrow logic releases payment to the freelancer  
&nbsp;&nbsp;↓  
&nbsp;&nbsp;If resolved for refund, escrow logic processes a refund according to the agreed rules  
&nbsp;&nbsp;↓  
&nbsp;&nbsp;Transaction status and Stellar Expert links are displayed for verification  
&nbsp;↓  
&nbsp;Upon completion, both the client and freelancer may leave a review

&nbsp;

## **3.10 Technical Milestones**

The development of the Dispute Management Module will be completed through a structured 30-day implementation sprint. Each milestone focuses on a major engineering activity required to deliver a fully functional and integrated module.&nbsp;

| Milestone                                                           | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| :------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Milestone 1 – System Design and Technical Foundations               | Define the dispute lifecycle, authorization rules, contract state, errors, events, Convex dispute and event records, evidence associations, planned queries and mutations, participant routes, protected Next.js administrator routes, shared interface components, and automated test foundations. Establish four attributable branches and draft pull requests with substantive commits from all four engineers.                                            |
| Milestone 2 – Core Feature Development                              | Implement Soroban mark_disputed and resolve_dispute operations, administrator authorization, basis-point settlement logic, Convex case creation, evidence and response functions, audit events, notifications, participant submission and tracking interfaces, administrator review controls, and automated tests for each technical layer.                                                                                                                   |
| Milestone 3 – Escrow Integration and Failure Recovery               | Deploy the dispute-capable contract to Stellar Testnet and integrate the Soroban, Convex, participant, and administrator work. Implement transaction-state tracking, dispute and escrow synchronization, reconciliation, idempotent retry behavior, protected evidence access, unauthorized-action rejection, transaction links, and recoverable marking or settlement failure states.                                                                        |
| Milestone 4 – Integration Testing, Testnet Validation, and Evidence | Resolve integration defects; merge four attributable, role-specific pull requests; complete at least 20 automated tests with zero required failures; demonstrate at least five complete Stellar Testnet dispute lifecycles covering client, freelancer, and split outcomes; verify application and Soroban state agreement; and submit the reviewer deployment, Stellar Expert links, screenshots, test and state-transition reports, and concise demo video. |

&nbsp;

## **3.11 Security Considerations**

Security is a critical aspect of the Dispute Management Module due to its direct interaction with escrow-backed transactions and sensitive dispute information. The implementation incorporates multiple security measures to protect dispute records, maintain data integrity, and ensure that only authorized users may perform dispute-related operations.

The project incorporates the following security considerations:

&nbsp;

| Risk                              | Mitigation/Security Control                                                                      |
| :-------------------------------- | :----------------------------------------------------------------------------------------------- |
| Unauthorized dispute access       | Verify participant or administrator identity for every protected read and write.                 |
| Unauthorized settlement           | Require protected administrator access and the configured Soroban platform-administrator wallet. |
| Invalid state transition          | Enforce an explicit transition matrix and reject terminal, duplicate, or incompatible actions.   |
| Duplicate marking or settlement   | Use idempotent request identifiers and transaction-state guards.                                 |
| On-chain and application mismatch | Reconcile against authoritative Soroban state and retain transaction hashes and error details.   |
| Unsafe retry after failure        | Record the failure state and require a controlled retry that cannot duplicate settlement.        |
| Incorrect evidence association    | Validate attachment ownership, readiness, case association, and access permissions.              |
| Split calculation error           | Validate basis points and verify freelancer payout plus client refund equals total escrow.       |
| Missing audit history             | Record actor, role, timestamp, state change, evidence action, and transaction reference.         |

&nbsp;

These security measures help ensure that dispute handling remains transparent, reliable, and resistant to unauthorized modification while maintaining consistency with Highrable's existing escrow infrastructure.

&nbsp;

# **4\. Scope of Work (30-Day Deliverables)**

&nbsp;

## **4.1 In-Scope Deliverables**

| Deliverable                                                                                                                 | Description (What will be built or produced?)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Why this matters                                                                                                                                                     |
| :-------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Smart Contracts**                                                                                                         |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |                                                                                                                                                                      |
| Deliverable 1: Soroban Dispute Contract Feature — Soroban Smart Contract Engineer                                           | Implement mark_disputed, resolve_dispute, administrator authorization, state guards, resolution events, client/freelancer/split settlement, Rust tests, and Testnet deployment. Required repository output: instawards/dispute-contract branch, weekly commits, contract code and tests, and a substantive merged pull request.                                                                                                                                                                                                           | Creates the on-chain authority for pausing and settling disputed escrow.                                                                                             |
| **Backend**                                                                                                                 |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |                                                                                                                                                                      |
| Deliverable 2: Convex Dispute Backend — Convex Backend Engineer                                                             | Implement dispute and event records, participant and administrator authorization, evidence association, lifecycle queries and mutations, audit history, notifications, transaction states, retry, reconciliation, Soroban synchronization, and backend tests. Required repository output: instawards/dispute-backend branch, weekly commits, backend code and tests, and a substantive merged pull request.                                                                                                                               | Creates the protected application record and keeps it consistent with Soroban.                                                                                       |
| **Frontend**                                                                                                                |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |                                                                                                                                                                      |
| Deliverable 3: Participant Dispute Interface — Participant Frontend Engineer                                                | Implement case creation, evidence submission, responses, participant case list and detail views, timeline, status, transaction links, access guards, validation, loading/error/retry states, responsive behavior, and frontend tests. Required repository output: instawards/dispute-participant-ui branch, weekly commits, participant-interface code and tests, and a substantive merged pull request.                                                                                                                                  | Gives clients and freelancers a complete, understandable, and secure dispute workflow.                                                                               |
| Deliverable 4: Administrator Review and Resolution Interface — Administrator Frontend Engineer                              | Implement protected dispute queue and detail views, evidence review, response-state controls, outcome selection, basis-point input, Soroban execution, failure and retry behavior, settlement confirmation, and administrator-interface tests. Required repository output: instawards/dispute-admin-ui branch, weekly commits, administrator-interface code and tests, and a substantive merged pull request.                                                                                                                             | Gives the authorized administrator a controlled path from evidence review to verified settlement.                                                                    |
| **Testing & Validation**                                                                                                    |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |                                                                                                                                                                      |
| Deliverable 5: Automated Testing and Stellar Testnet Validation — Cross-Cutting Team Deliverable                            | Complete at least 20 passing automated tests with zero required failures: at least 5 Soroban contract tests, 8 Convex backend tests, 4 participant-interface tests, and 3 administrator-interface and end-to-end tests. Complete at least five full Stellar Testnet dispute lifecycles covering client refund, freelancer payout, and split settlement; demonstrate rejection of defined unauthorized role actions; and verify that dispute and escrow records match authoritative Soroban outcomes for 100% of demonstrated settlements. | Verifies that the feature works across the full stack, enforces authorization and state-transition rules, and remains synchronized with on-chain settlement results. |
| **Reviewer Evidence**                                                                                                       |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |                                                                                                                                                                      |
| Deliverable 6: Reviewer Evidence Package — Cross-Cutting Team Deliverable                                                   | Submit four role-specific branches with weekly commit histories, four substantive attributable merged pull requests, source and test links, CI results, the Stellar Testnet contract identifier, at least five Stellar Expert transaction links, API and state-transition documentation, synchronized dispute and escrow records, a reviewer-accessible deployment, screenshots, technical reports, and a concise demo video.                                                                                                             | Gives reviewers direct, attributable, and independently verifiable proof that every deliverable and acceptance target was completed.                                 |
| **Out-of-Scope (Explicitly Not Included)** List anything that might be assumed but is not included in this Instaward scope. |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |                                                                                                                                                                      |
|                                                                                                                             | Production settlement with real funds; formal third-party security audit Automated judgment of dispute evidence New wallet or payment-gateway features Reputation, matching, discovery, or recommendation features Native mobile applications; multi-chain support Long-term operations Non-engineering activities. Pre-approval work cannot be submitted as completion evidence.                                                                                                                                                         |                                                                                                                                                                      |

&nbsp;

## **4.2 Deliverable-Aligned Budget Request**

| Requested Budget Amount&nbsp; | Rationale for Budget Request                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| :---------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **\$5,000.00**                | This technical-only budget funds four engineering roles, planned integration and iteration work, and the infrastructure required to test and demonstrate the feature. **Soroban Smart Contract Engineer** \- **$1,100.**Budgetedfor**44engineeringhours**overthe30-daysprint,averaging**11hoursperweek**ataplanningrateof**$25 per hour**, for a total of **$1,100**. Time is allocated to implementing dispute smart contract logic, administrator authorization, settlement functionality, automated Rust testing, Testnet deployment, and integration with the application. **Convex Backend Engineer** \- **$1,100.** Budgeted for **44 engineering hours**, averaging **11 hours per week** at **$25perhour**,foratotalof**$1,100**. Development includes dispute data models, lifecycle APIs, authorization, evidence management, synchronization with Soroban, audit history, notifications, automated testing, and backend integration. **Frontend Engineer 1** \- **$900.**Budgetedfor**36engineeringhours**,averaging**9hoursperweek**at**$25 per hour**, for a total of **$900**. Hours cover administrator review interfaces, dispute resolution workflows, settlement controls, retry handling, frontend testing, and integration with Soroban. **Frontend Engineer 2** \- **$900\.** Budgeted for **36 engineering hours**, averaging **9 hours per week** at **$25perhour**,foratotalof**$900**. Work includes participant dispute interfaces, evidence submission, response workflows, transaction status, frontend validation, testing, and integration. **Testing Infrastructure and Hosting – $500.**Thisallocationcoversthetechnicalinfrastructurerequiredthroughoutthe30-daydevelopmentsprinttobuild,validate,anddemonstratetheDisputeManagementModule.Thebudgetincludes**StellarTestnetRPCaccessandtransactionverification($150\)** to validate smart contract interactions and generate reviewer-verifiable transaction records, **continuous integration (CI) test execution and test artifacts ($100)**toautomatetestingandmaintainbuildreliability,**reviewer-accessiblepreviewdeploymentandhosting($150\)** to provide a live environment for evaluating completed features, and **technical evidence storage and demo hosting (\$100)** for screenshots, reports, transaction references, and demonstration videos required for Instawards submission. Any infrastructure costs exceeding this allocation will be covered by the project team. **Technical Integration, Bug Fixing, and Iteration – $500.**Budgetedfor**20engineeringhours**,averaging**5teamhoursperweek**overthefour-weeksprint,ataplanningrateof**$25 per hour**, totaling **$500**.Eachofthefourengineersisallocated**5additionalhours**toresolvecross-layerintegrationissues,addressfailedtransactionscenarios,fixdefectsdiscoveredduringtesting,implementreviewerfeedback,andperformfinaltechnicalrefinementsbeforesubmission.Thesehoursensurethatthesmartcontract,backend,frontend,andtestingcomponentsoperatereliablyasacompletesystemratherthanasindividualmodules.**Total**:180engineeringhoursand**$5,000**. Effective hours, including each engineer’s five iteration hours, are 49 hours for the Smart Contract Engineer, 49 hours for the Convex Backend Engineer, 41 hours for the Participant Frontend Engineer, and 41 hours for the Administrator Frontend Engineer. Every funded engineer must contribute substantive code or tests in each sprint week and provide branch, weekly commit, pull-request, test, and merge evidence. The \$25/hour figure is a planning rate and is not an invoiced-timesheet requirement unless Instawards requests timesheets. **Total: \$5,000** |

&nbsp;

# **5\. 30-Day Execution Plan & Timeline**

&nbsp;

## **5.1 Weekly Breakdown**

|       Week        | Planned Work                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Expected Output                                                                                                                                                                          |
| :---------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Week 1 — 50 hours | **Soroban Smart Contract Engineer** — 13h: Define contract state, errors, events, signatures, fixtures, and initial mark_disputed code. **Convex Backend Engineer** — 12h: Implement dispute/event schema foundation, roles, authorization helpers, and backend test harness. **Frontend Engineer 1**— 10h: Implement protected administrator routes, queue/detail structure, role gate, shared review components, and test harness. **Frontend Engineer 2**— 10h: Implement participant routes, dispute form structure, shared components, validation, and frontend test harness.                                                     | Four active branches, substantive commits from all four engineers, four draft pull requests, initial automated tests, and technical interface notes.                                     |
| Week 2 — 50 hours | **Soroban Smart Contract Engineer** — 12h: Complete mark_disputed, resolve_dispute, administrator authorization, basis-point settlement, events, and core Rust tests. **Convex Backend Engineer** — 13h: Implement case creation, evidence, responses, lifecycle queries/mutations, events, notifications, and authorization tests. **Frontend Engineer 1** — 10h: Implement dispute queue, evidence review, status controls, resolution choices, and protected route integration. **Frontend Engineer** **2** — 10h: Implement case creation, evidence submission, responses, list/detail views, and Convex integration.              | Updated code and tests in all four pull requests; working contract and backend paths; functional participant and administrator feature slices.                                           |
| Week 3 — 50 hours | **Soroban Smart Contract Engineer** — 13h: Complete edge-case tests, deployment configuration, Testnet deployment, events, and integration fixes. **Convex Backend Engineer** — 13h: Implement transaction states, synchronization, retry, reconciliation, audit history, and negative authorization tests. **Frontend Engineer 1** — 11h: Implement basis-point input, Soroban execution, failure/retry behavior, settlement confirmation, and interface tests. **Frontend Engineer** **2** — 10h: Implement timeline, transaction links, participant guards, loading/error/retry states, responsive behavior, and integration tests. | End-to-end feature available in reviewer deployment; Testnet contract and initial transaction links; continued commits and test results from all four engineers.                         |
| Week 4 — 50 hours | **Soroban Smart Contract Engineer** — 12h: Fix integration defects, complete contract coverage, verify deployment, and capture transaction evidence. **Convex Backend Engineer** — 12h: Fix synchronization defects, complete backend tests, validate final records, and prepare API/state documentation. **Frontend Engineer 1** — 10h: Resolve administrator-interface defects, complete settlement tests, run demo flows, and capture administrator evidence. **Frontend Engineer** **2** — 11h: Resolve participant-interface defects, complete accessibility and end-to-end tests, and capture participant evidence.              | Four merged pull requests, at least 20 passing tests, at least five complete Testnet lifecycles, at least five Stellar Expert links, reviewer deployment, final reports, and demo video. |

&nbsp;

# **6\. Evidence of Completion (Required)**

&nbsp;

**Important guidance:** Evidence should be clear, verifiable, and easy to review by the Ambassador Chapter Lead **with minimal technical expertise**.

&nbsp;

## **6.1 Planned Evidence to Be Submitted**

| Deliverable                                                     | Evidence Type (link, repo, demo, screenshot, doc, tx hash, etc.)                                                                                                                                                                                             | Description                                                                                                                                                                                                                                                                                   |
| :-------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deliverable 1: Soroban Dispute Contract Feature                 | Branch and weekly commit history, merged pull request, contract source, Rust test output, CI result, Testnet contract identifier, and Stellar Expert links                                                                                                   | Proves the Soroban Engineer implemented and tested dispute marking, administrator resolution, settlement outcomes, and Testnet deployment.                                                                                                                                                    |
| Deliverable 2: Convex Dispute Backend                           | Branch and weekly commit history, merged pull request, schema and function links, automated test output, API/state documentation, and synchronized records                                                                                                   | Proves the Backend Engineer implemented authorization, evidence, lifecycle, audit, notifications, retry, and Soroban synchronization.                                                                                                                                                         |
| Deliverable 3: Participant Dispute Interface                    | Branch and weekly commit history, merged pull request, source links, frontend test output, reviewer deployment, screenshots, and recording                                                                                                                   | Proves the Participant Frontend Engineer implemented client/freelancer creation, evidence, responses, timeline, transaction, and failure-state flows.                                                                                                                                         |
| Deliverable 4: Administrator Review and Resolution Interface    | Branch and weekly commit history, merged pull request, protected route/page links, interface test output, reviewer deployment, screenshots, transaction links, and recording                                                                                 | Proves the Administrator Frontend Engineer implemented evidence review, status controls, client/freelancer/split settlement, retry, and confirmation flows.                                                                                                                                   |
| Deliverable 5: Automated Testing and Stellar Testnet Validation | Consolidated automated test report, CI results, Testnet lifecycle validation report, defined negative authorization cases, Soroban and application-state comparison, and settlement transaction references                                                   | Proves that at least 20 required automated tests passed with zero required failures, at least five complete Testnet dispute lifecycles were executed, all three settlement outcomes were demonstrated, unauthorized actions were rejected, and demonstrated records matched Soroban outcomes. |
| Deliverable 6: Reviewer Evidence Package                        | Four role-specific branch histories, four substantive attributable merged pull requests, source and test links, Testnet contract identifier, at least five Stellar Expert links, reviewer deployment, screenshots, technical reports, and concise demo video | Provides a complete, reviewer-accessible evidence package that directly maps implementation artifacts and validation results to all six deliverables.                                                                                                                                         |

&nbsp;

## **6.2 Evidence Verification Checklist (For Ambassador Use)**

For each deliverable, the Ambassador Chapter Lead will assess whether evidence is present and sufficient.

| Deliverable   | Evidence Present | Evidence Partial | Evidence Missing | Comments |
| :------------ | :--------------: | :--------------: | :--------------: | :------- |
| Deliverable 1 |        ☐         |        ☐         |        ☐         |          |
| Deliverable 2 |        ☐         |        ☐         |        ☐         |          |
| Deliverable 3 |        ☐         |        ☐         |        ☐         |          |
| Deliverable 4 |        ☐         |        ☐         |        ☐         |          |
| Deliverable 5 |        ☐         |        ☐         |        ☐         |          |
| Deliverable 6 |        ☐         |        ☐         |        ☐         |          |

&nbsp;

## **6.3 Success Metrics**

| Metric                                                                     | Target                                  |
| :------------------------------------------------------------------------- | :-------------------------------------- |
| Planned technical engineering effort                                       | 200 hours                               |
| Sprint weeks with substantive code or test commits from all four engineers | 4 of 4                                  |
| Role-specific branches                                                     | 4                                       |
| Attributable substantive pull requests merged                              | 4                                       |
| Soroban contract tests                                                     | At least 5                              |
| Convex backend tests                                                       | At least 8                              |
| Participant-interface tests                                                | At least 4                              |
| Administrator-interface and end-to-end tests                               | At least 3                              |
| Total required automated tests                                             | At least 20                             |
| Required automated test failures                                           | 0                                       |
| Complete Stellar Testnet dispute lifecycles                                | At least 5                              |
| Client, freelancer, and split settlement outcomes                          | All 3 demonstrated                      |
| Unauthorized role-action cases                                             | 100% of defined negative cases rejected |
| Stellar Expert transaction links submitted                                 | At least 5                              |
| Dispute and escrow records match authoritative Soroban outcomes            | 100% of demonstrated settlements        |
| Reviewer deployment, technical reports, and demo video                     | Submitted                               |

## **6.4 Implementation Progress Snapshot — Deliverable 4 (2026-10-24)**

This snapshot records source-level progress at repository commit `db29e01293cadfaedee42bd1505057c72e3b819f`, reviewed from baseline `581ff0a58045cacf36bbcc20fa6a0489671d3e8b` on `instawards/dev/christelle-Backend` and `instawards/dev/carl-Smart_Contract`. It supplements the SOW acceptance targets; it does not change them.

**Deliverable 4 status:** the protected administrator queue and case detail, session handling, evidence and review controls, resolution selection, Soroban settlement, and recovery path are substantially present in source. The new preflight compares saved Convex dispute/escrow context with current Soroban participants and status before recording a settlement attempt. Recovery distinguishes unsigned attempts from chain failures and can discover a prior successful resolution in a bounded transaction-history scan, verify it through Soroban RPC, and reconcile it without submitting another transaction. Local test files cover these boundaries, but this snapshot does not include a fresh test run or verified live settlement.

| SOW workstream                                  | Deliverable 4 impact in this snapshot                                                                                                                                            | Remaining SOW evidence or acceptance boundary                                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Soroban dispute contract**                 | Admin execution consumes the existing `resolve_dispute` call and checks the configured contract, actor, escrow, share, and resulting escrow status.                              | No production escrow contract source change or matching deployed-contract proof is established by this range.                                                                                                                                                                                                                                        |
| **2. Convex dispute backend**                   | Adds settlement preflight context, attempt reconciliation, and regression coverage around assignment and settlement state.                                                       | Verify application records against Soroban in live Testnet lifecycles.                                                                                                                                                                                                                                                                               |
| **3. Participant interface**                    | Existing participant status and timeline paths can consume the recorded admin review and settlement outcomes; shared wallet presentation and cross-interface tests are improved. | Participant SOW evidence (review deployment, screenshots, recording, and Testnet references) is not established here.                                                                                                                                                                                                                                |
| **4. Administrator interface**                  | Main contribution: clearer protected queue/detail and more reliable start, execution, confirmation, and recovery behavior.                                                       | The implementation review is at [`Highrable-Instawards-Deliverable-4-Implementation-Review.md`](./Highrable-Instawards-Deliverable-4-Implementation-Review.md). A current admin test report, role-attributable branch/merged PR evidence, reviewer deployment, screenshots, transaction links, and recording remain necessary for formal acceptance. |
| **5. Automated testing and Testnet validation** | Adds admin, backend, wallet, deadline, marketplace, and CI test coverage.                                                                                                        | No fresh passing suite result or five complete Testnet lifecycles are claimed by this snapshot; client refund, freelancer payout, split settlement, and state synchronization still require live evidence.                                                                                                                                           |
| **6. Reviewer evidence package**                | Adds a source-grounded implementation review and commit traceability for the two reviewed development branches.                                                                  | The full package still needs consolidated test/CI output, the Testnet contract identifier, at least five Stellar Expert links, reviewer deployment, screenshots, and a concise demo video.                                                                                                                                                           |

The reviewed refs use developer-named branch paths rather than the planned role-specific `instawards/dispute-admin-ui` path. Their merged history demonstrates implementation activity, but this naming and the missing live evidence mean Deliverable 4 and the whole sprint should not be marked formally complete from this snapshot alone.

&nbsp;

# **7\. Next-Step Alignment**

&nbsp;

## **7.1 Anticipated Next Step After Completion**

After this Instaward, the most likely next step is:

- [x] &nbsp;Apply to SCF Build Award
- [x] &nbsp;Continue development independently
- [x] &nbsp;Apply for a follow-on Instaward (if eligible)
- [ ] &nbsp;Seek other ecosystem support
- [ ] &nbsp;Other:&nbsp;

&nbsp;

# **8\. Instawards Constraints Acknowledgement**

&nbsp;

By submitting this SOW, the Builder acknowledges:

- [x] &nbsp;This scope will be completed within **30 days or less**.
- [x] &nbsp;Instawards support execution, not open-ended exploration.
- [x] &nbsp;A project may receive **no more than two follow-on Instawards**.
- [x] &nbsp;Each Instaward is capped at **\$5,000**.
- [x] &nbsp;Total Instawards funding may not exceed **\$15,000**.

&nbsp;

# **9\. Submission Confirmation**

Once finalized, this Statement of Work will be submitted by the Ambassador Chapter Lead via the Instawards Airtable submission form for review and approval.
