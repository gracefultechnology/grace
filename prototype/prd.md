# Grace — Current Platform & Prototype Specification

> **Canonical alignment:** This section reflects the current Grace prototype (`prototype/Grace Redesign Prototype.html`, `prototype/layer/core.js`, `prototype/companion.html`) and Quint specs (`spec/`). Earlier narrative and Phase 1 bill-pay exploration sections below are retained for historical context and design continuity; where they differ, this specification and `spec/` govern.

## Tablet Home Track (7/8-Stop Layout) & Eight Default Web Shortcuts

- **Home track (`spec/app/shell.md`, `prototype/layer/core.js`):** Grace's tablet Home uses a **7-stop track** by default when `GRACE_ENABLE_VIDEO_CALLING=false` (hiding the Video calling card/page) and an **8-stop track** when `GRACE_ENABLE_VIDEO_CALLING=true`, with deterministic reflow and no empty slots or empty pages.
- **Eight default quarter-tile web shortcuts (`spec/app/shortcuts.md`):** Arranged in two 2×2 clusters (`Shortcuts` header with `Edit` opening `Settings → Home shortcuts`, up to 16 shortcuts total, 2-tile clusters stacking vertically as a 1×2 half-slot):
  1. **YouTube** (`Videos`) — holds the Videos quarter-tile position on Home while native family Videos remains accessible by voice, Photos/clips, saved route, and Companion
  2. **Spotify** (`Music`)
  3. **Instacart** (`Delivery`)
  4. **Uber** (`Rides`)
  5. **TaskRabbit** (`Home Services`)
  6. **Facebook** (`Social`)
  7. **Instagram** (`Social`)
  8. **Wikipedia** (`Encyclopedia`)
- Separate Delivery and Services Home cards are retired: Instacart and TaskRabbit open directly inside Grace's browser with her on-screen assistive guide. Margaret always taps every Sign in, Pay, Request ride, Confirm booking, Cancel, Post, or Share button herself.

## Caregiver Companion App (iOS & Android)

- **Platform & navigation (`spec/companion/index.md`):** Built for **iOS and Android** (`apps/companion`, Capacitor 8) for Margaret's Care Circle (primary caregiver: **Susan**). Exposes **three primary tabs** on distinct routes — **Home** (`home`), **Calendar** (`calendar`), and **People** (`people`) — plus **My page** behind the "You" tile and a one-time **Pairing** flow. There is no Grace chat tab on the phone; Companion never captures the phone's screen (`MediaProjection`/ReplayKit) and never binds an Android `AccessibilityService`.
- **Pairing:** Requires a signed-in Grace account before consuming a household invite, rejects expired/replayed/wrong-account/revoked invites on the server, and asks *"What do you call her?"* so every screen, button, and notification uses that chosen name (or her first name from the invite).
- **Care Plan labels (`spec/companion/todayDigest.md`):** Shown only on Margaret's page using the canonical prototype labels:
  - **On her own** (`Independent`) — *"She approves everything herself"*
  - **With her OK** (`Collaborative`) — *"You help when she says yes"*
  - **Without waiting** (`ManagedMemorySupport`) — *"Screen help starts by itself unless she says Not now"*
- **Send to [senior] (4 media kinds):** Caregivers can send **Photos**, **Short clips** (`<= 3` minutes / 180 s), **Radio stations** (up to 6 stations added from Companion, attributed to who added them), and **Shows** (via YouTube link). Each item displays `"Sending…"` until Margaret's tablet confirms receipt in its catalogue, and only then `"Sent"`.

## Zone-1 HIPAA Enclave & Zero-Knowledge Shamir Vault

- **Zone-1 HIPAA Enclave (`spec/platform/phiEnclave.md`):** Isolates all Protected Health Information (PHI) inside an executed-BAA Zone-1 enclave (RDS/Cloud SQL PostgreSQL with forced Row-Level Security via `SET LOCAL app.current_household_id`, S3/GCS with cloud-KMS CMEK per-household `H-DEK`, Bedrock/Vertex zero-data-retention LLMs, AWS SES BAA auth email, Telnyx BAA SIP, LiveKit BAA SFU, and direct HIPAA streaming voice relay) on gray-clouded (DNS-only) hostnames. Non-BAA proxies and Zone-2 vendor endpoints are refused for PHI.
- **Cryptographic shredding & WORM audit (`spec/shared/auditLog.md`):** Household deletion purges active PHI and cryptographically shreds the household `H-DEK` so historical backups become permanently unrecoverable, while retaining pseudonymized 6-year (`>= 2192` days) immutable WORM audit records.
- **Zero-Knowledge Shamir Vault (`spec/shared/vaultCrypto.md`):** Household credentials and private records are stored in zero-knowledge encrypted envelopes. Executor vault recovery requires **2-of-2 Shamir share reconstruction**, loud alerts, and a **72-hour uncancelled waiting window** that aborts immediately if Margaret vetoes it.

## Local PII Redaction

- **On-device PII redaction (`spec/app/localPii.md`):** Controlled by an explicit user toggle backed by the lightweight local redaction model (`nym-pii-multilingual-small`, optional `bert-tiny-pii-router`, via `libelizainference.so`).
- Enabling loads the local redaction model; disabling unloads it so the disabled state never keeps the model loaded or scanning. Deterministic secret-field protection remains active regardless of the toggle.

## Dual Independent Default-OFF Feature Flags (Video Calling & Remote Screen Control)

- **Default-OFF flags (`spec/app/shell.md`, `spec/shared/calling.md`):** Video calling and full-tablet remote screen control are gated behind two independent household feature flags that both default to `false` (OFF):
  - `GRACE_ENABLE_VIDEO_CALLING=false` (`videoCallingEnabled`)
  - `GRACE_ENABLE_REMOTE_CONTROL=false` (`remoteControlEnabled`)
- **Coupling invariant:** `remoteControlEnabled => videoCallingEnabled` (`effectiveRemoteControl = videoCallingEnabled && remoteControlEnabled`).
  - While `videoCallingEnabled` is `false`, video calling and remote screen control surfaces are hidden and disabled on both tablet and Companion (7-stop Home track).
  - While `remoteControlEnabled` is `false` (even when `videoCallingEnabled` is `true`), screen-view/remote-control permissions (`Can see my screen`, `Can control my screen`) and all remote-control UI stay hidden and disabled.
- **Full-tablet SFU remote control & `<150ms` kill switch:** When both flags are `true`, full-tablet SFU screen sharing and remote input operate only inside a connected call with Margaret's consent, Face ID before a helper takes control, automatic masking of protected surfaces (Passwords, Documents, Access Settings), and Margaret's hardware/on-screen/voice **Stop** kill switch terminating sharing and remote input in **`<150ms`** while the call continues. Grace has no drop-in mode and no dedicated agent phone number.

---

# On-screen helper

Margaret is 77 and lives alone, with family close enough to visit but too far away to drop in whenever something goes wrong.

She manages her shopping, keeps her appointments on a paper calendar, and understands her monthly income and expenses. Her daughter, Susan, helps with the things that have become awkward: an unfamiliar online form, an account that will not open, an email attachment she needs to download and send back.

Their arrangement has grown gradually. Neither remembers deciding that Susan would become responsible for so much of Margaret’s digital life.

Margaret uses her phone every day. She reads family messages, answers calls, and looks at photographs. Familiar screens are comfortable. She can follow the steps she knows. But when an unfamiliar screen appears, she becomes unsure about what to do. She reads the instructions again, looking for something that matches but hesitates: *‘I don’t know what to do next,*’ and *‘could trying again make things worse’*? Often, she leaves it until Susan can help.

She is willing to accept help. What bothers her is having to organize ordinary parts of her life around when help is available.

## **How paying a bill became something they do together**

For years, Margaret paid her household bills on paper. She checked the amount, wrote the check, and recorded the payment. She could see what she had done.

More recently, Susan helped her start paying the electricity company online. They set up her account together. Susan saved the website and wrote the steps on a sheet of paper: where to sign in, where to find the bill, which button to press.

For a while, it worked. Margaret kept the instructions beside her phone and followed them each month.

Then the website changed.

The button in Susan’s instructions was no longer there. A sign-in screen asked for a code sent by email. Margaret knew how to open her email, but returning to the payment page was another matter. She found herself opening the website again and wondering whether she had started a second attempt.

She called Susan, who was at work.

Susan saw her mother’s name and stepped into the hallway. She had ten minutes before her next meeting.

“Everything okay?”

“Yes, I’m just trying to do the electricity. It’s asking me for something that isn’t on your instructions.”

“Okay. What does it say?”

Margaret began reading from the top of the screen. Susan listened, trying to picture the page.

“Can you see ‘Payments’?”

“No. It says ‘Verify.’”

“What does it say underneath that?”

Margaret brings the phone closer.

“‘We’ve sent a code to…’ Yes, that’s my email address.”

“Okay. You’ll need that code to finish signing in. Can you open your email?”

“Do I close this?”

“Leave that page open. Just switch to your email.”

“I’m not sure how to get back there.”

“I’ll talk you through it. First, go to your home screen, like you do when you want to open your messages.”

Margaret hesitated, then returned to the home screen.

“Okay. I can see my apps.”

“Open your email.”

Margaret put the call on speaker and searched for the email. She found a message from the electricity company, but she could not tell whether it was the new one or the one from her earlier attempt.

“There are two of them.”

“Did you try signing in earlier?”

“Yes, before I called you.”

“All right. Can you see the time beside each message?”

Margaret opened one, then returned to the inbox.

“I can’t tell which one you mean.”

Susan glanced through the meeting-room window. Her colleagues were gathering.

“Okay, Mum. I’ll look here.”

Margaret had previously given Susan access to her email so she could help with account problems. Susan opened her mother’s inbox on her own phone and found the newest verification message.

“I’ve found it. Can you get back to the electricity page?”

Margaret switched screens.

“It’s asking me to sign in again.”

Susan paused. Finding the email had been straightforward. Getting her mother back to the right place was still difficult when she could not see the screen.

“Don’t request another code yet. Tell me exactly what it says.”

“Are you busy?”

“I’ve got a meeting starting.”

“I’m sorry. I thought it would be quick.”

“It’s okay, Mum. Let’s leave it for now. I’ll look with you tonight.”

After they hung up, Susan wrote “Mum—electricity” at the edge of her meeting notes. She could access the accounts, but she still needed time to deal with them.

That evening, Susan called with her laptop open. Margaret had previously given her access to the electricity account as well as her email, so she could help when things went wrong.

“Let me bring it up here, Mum.”

Susan signed in, retrieved the verification code from Margaret’s inbox, and checked the payment history. No payment had been made for the current bill.

“It’s still unpaid. Do you want me to do it now?”

“Yes, please. I don’t want to go through all that again.”

Susan read out the bill amount and confirmed which saved bank account Margaret wanted to use. Margaret agreed, and Susan submitted the payment.

“That’s done. I’ve got the confirmation.”

“Oh, good. Thank you.”

Margaret put away her instructions. Susan closed the laptop and went back to her evening.

The bill was paid, and both felt relieved. But they had finished by moving the task onto Susan’s screen. Margaret had never found her way through the steps on her own phone.

The next month, when the electricity email arrived, she called Susan before trying.

## **Meeting Grace**

Margaret receives her Grace tablet and places it on the kitchen table.

When she turns it on, the screen opens to a simple greeting. There are no rows of unfamiliar apps to choose from.

“Hi, I’m Grace. What’s your name?”

The words appear in large text as Grace speaks. Grace's words fill in on screen as it speaks, and a Stop button lets her cut it short. When Grace asks her something, the screen shows "Listening…" so she knows she can answer aloud. There is always a Type button beside it.

“Margaret.”

"Hello, Margaret. Which language would you like us to use? You can say it, or tap one."

English, Español and Français appear on screen, with More languages.

"English."

They begin by making the tablet comfortable for her.

“Now, how does this speaking pace feel? Would you like me to speak slower, faster, or stay at this speed?”

“A little slower.”

Grace adjusts its pace.

“How does this sound?”

“Yes, that’s better.”

“I’ll use this pace. You can ask me to change it anytime.”

Next, Grace asks about the words on the screen.

“Can you read this comfortably, or would you like it larger?”

“A bit larger.”

The text grows while Margaret watches.

“Another little bit.”

It grows again. Margaret moves the tablet back to where she would naturally leave it on the table.

“That’s good.”

“Your choices are saved. You can ask me to change them whenever you like.”

Margaret has already learned something about using Grace: she can say what she needs, see what changes, and correct it. She does not have to find a settings menu or get everything right on the first try.

## **What Grace does**

Once Margaret is comfortable, Grace introduces its purpose in one sentence.

“I help you get everyday things done on this tablet by understanding what’s on your screen, guiding you through confusing steps, and doing the parts you ask me to—with you in control.”

Then it shows her where to find that help.

“When you wake your tablet, you’ll see this.”

The screen shows a large **Talk to Grace** button and a clearly labeled **Close** button.

“Tap ‘Talk to Grace’ when you need me. Choose ‘Close’ when you want to use the tablet on your own.”

Margaret tries closing it.

The greeting disappears, leaving a small Grace button at the edge of the screen.

“I’ll also be here while you’re using the tablet. Tap this button whenever you want help.”

The button briefly highlights. Margaret taps it, and Grace opens again.

She knows how to put Grace away and bring it back.

## **Starting with something that matters**

“What task do you need help with today?”

Margaret looks at the sheet of instructions she keeps beside her phone.

“I need to pay my electricity bill. My daughter usually helps me.”

“We can work through that together. How do you receive the bill—by email or on paper?”

“Email. It’s on my phone.”

“You can open that same email on this tablet. Which email service do you use?”

“Gmail, I think.”

Grace shows the Gmail name and symbol.

“Does this look familiar?”

“Yes, that’s it.”

“Would you like to connect your Gmail account so I can find your electricity bill for you? It also lets me help find sign-in codes when you need them.”

“Yes, please.”

Grace asks first, then opens Google's own sign-in page and moves to the side of the screen. A label beside each box tells her what to type. "This is Google's own page. Only Google sees your password." Margaret enters her Gmail address and password, then completes Google's verification.

Once sign-in succeeds, the tablet’s password manager offers to save those details.

“Would you like to save your Gmail username and password? Your password manager can help enter them when you need to sign in again.”

“Yes, please.”

Margaret confirms the save.

“They’re saved. If someone you trust helps with your accounts, you can share your usernames and passwords with them. You can share all of them or choose specific accounts.”

“My daughter Susan helps me with that.”

“Would you like to set up her access now, or finish your electricity bill first?”

“The bill first.”

“Of course. Nothing has been shared. Let’s finish connecting Gmail so I can find the bill.”

Google displays the connection permissions. Grace points out that Google is also asking to manage her contacts, which the bill doesn't need. "You can untick it on Google's page, and I'll still work." Margaret decides; Grace never unticks it herself. Grace explains what access is being requested, including whether it extends beyond the messages needed for this bill.

Margaret reviews and approves the connection.

The Google page closes, returning her to Grace.

“Gmail is now connected. I see an email from Edison that says your bill is ready. Is Edison your electricity company?”

“Yes.”

“Would you like me to open it?”

“Please.”

Grace opens the attached bill and presents the company name, service address, amount, and due date in Margaret’s preferred text size. A “View original bill” button sits beneath the details.

“I’ve made the key details easier to read. You can open the original bill below, or ask me to show you any part of it.”

“Take your time. Let me know when you’re ready to continue, or ask me about anything on the bill.”

Margaret reads it.

“All right. I’d like to pay it today.”

“Would you like me to open Edison’s website and take you to the sign-in page?”

“Yes, please.”

## **Paying the bill with Grace**

A blue cursor with a small ‘Grace’ label appears on the screen, showing Margaret where Grace is about to tap.

“This blue pointer shows where I’m going to tap. You can say ‘Wait’ or tap ‘Pause’ at any time.”

Margaret watches the blue Grace cursor move to the browser icon. When it selects the icon, a small ring pulses outward from the cursor, making the tap visible. When the browser opens, the cursor moves to the address bar. A brief pulse marks the tap, then a blue outline stays around the bar to show it is selected. A blinking text caret appears inside, and Margaret watches Edison’s website address appear as Grace types. 

Grace enters Edison’s verified website address and loads the page. A short caption reads **“Opening Edison.”**

When the homepage finishes loading, Grace says, “I’ve kept your bill details handy. Let’s sign in to your Edison account.”

The pointer moves to the sign-in link. A blue outline appears around it, and the pointer pauses briefly before selecting it. Margaret can follow which control Grace is using and what happens next.

The sign-in page opens. The pointer stops moving, and the email-address field is highlighted.

Grace identifies what the sign-in field requires—an email address or a username—and gives a matching instruction. In Margaret’s case, the field asks for an email address.

Grace highlights the email field and the keyboard opens. Beside the field, Grace asks: "Use margaret.h@gmail.com?" It's the address from the Gmail account she connected earlier. Margaret says "Yes," and Grace enters it.

Next, Grace highlights the password field.

"Type your Edison password." A short label beside the password field repeats it.

Margaret checks her notebook and types the password. Concealed dots appear in the field, with a clearly labeled Show password button beside it. She can correct any character with the keyboard.

(Once she's saved the password in the password manager, as she did for Gmail, this step becomes another offer at the field.)

When the password is entered, Grace highlights “Sign in.”

Margaret taps “Sign in.” The password is concealed again as the sign-in proceeds.

Then the company asks for an email verification code.

Margaret recognizes the screen.

“This is where I get stuck.”

“The company has just sent a code to your connected email. I can bring it here.”

“Please.”

Grace retrieves the message matching this sign-in attempt. A field offer identifies the company and when the email arrived, with Yes / No, I'll type. Margaret taps Yes, Grace enters the code, and she continues.

She has not left the page. There is nothing to remember and no route to retrace.

The account opens.

## **Checking before paying**

After the verification code is accepted, Edison’s account overview opens. Grace has retained the electricity bill details – billing period, service address, account id, amount, and due date – into context.

“You’re signed in. This is your Edison account overview. Let’s check that it matches your bill.”

Grace brings the service address into view and highlights it. Its spoken question also appears as a short caption.

“Is this your address?”

“Yes, that’s mine.”

“That matches the bill you showed me.”

Still on the account overview, Grace scrolls to the current balance. It highlights the amount due and due date.

“This amount also matches your bill. Take a moment to check it.”

Margaret reads the numbers.

“Yes, that looks right.”

“Before we pay, shall I check whether a payment is already scheduled? That way it won't be paid twice.”

“Yes, please. Susan sometimes does it for me.”

“Then let’s look at the payment activity.”

Grace selects the website’s payment-activity link. A new page opens. It brings pending and scheduled payments into view.

“Edison isn’t showing a pending or scheduled payment here. Has Susan told you she’s paid this one?”

“No. I told her I wanted to try it myself.”

“All right. Shall I open the payment form?”

“Yes, please.”

Grace selects “Make a payment.” The form opens, showing the available payment methods.

A checking account is already saved with Edison. Grace highlights its label and last four digits.

“There’s a checking account saved here, ending in 2048\. Is that the one you want to use?”

Margaret checks her notebook.

“Yes, that’s the one.”

Grace selects it. The website marks that account as the payment method.

“Selected. Shall I fill in the full amount and today's date? Nothing is paid yet.”

“Yes, please.”

The amount field fills with the bill total. Grace selects today’s date, then brings both fields into view so Margaret can inspect them.

“The full amount is entered, with today as the payment date.”

Margaret notices an option beneath them.

“What’s that about automatic payments?”

Grace pauses and highlights the option without selecting it.

“That would let Edison collect future payments automatically. It’s currently off.”

“Leave it off. I want to check each bill.”

“I’ll leave it off. We’re preparing just this payment.”

Grace brings the website’s “Review payment” button into view.

“Shall I open the review page? That won't send the payment.”

“Yes.”

It selects the button. Edison’s review page opens, showing the amount, payment date, and selected checking account.

“Here are the details together. Nothing has been paid yet. Take your time checking them, and tell me if anything needs to change.”

## **Knowing it is finished**

When she is ready, Margaret taps the final payment button herself.

The website begins processing.

“Your payment has been submitted. We’re waiting for the company’s response,” Grace says. The same message remains on the screen. “There’s no need to press again.”

Margaret waits.

When the company returns a confirmation, Grace shows it alongside a plain-language result: the company has confirmed receipt of her payment for this bill. The amount, date, and confirmation number are visible.

“Edison has confirmed your payment, and I’ve saved the receipt. Take your time looking it over. When you’re ready, say ‘I’m done’ or tap **Done**.”

Margaret checks the amount and date.

“I’m done.”

“Before we finish, would you like Email and Electricity buttons on your home screen so you can get back to those websites easily?”

Two large tiles appear: **Email — Gmail** and **Electricity — Edison**, with options to save either, both, or **Not now**.

“Save both.”

Grace adds the shortcuts and shows Margaret where they are.

“They’re saved. Email opens Gmail, and Electricity opens Edison. You can still tap my button whenever you need help.”

“Thank you.”

Margaret closes Grace and sets the tablet down.

That afternoon, she has a moment of doubt. Previously, this would have meant calling Susan or opening the account and risking another confusing sequence.

Instead, she wakes the tablet. The **Talk to Grace** button is waiting where she learned to find it.

She taps it.

“Show me what we did with the electricity.”

The receipt comes back.

She can check without needing someone else to check for her.

## **A different kind of visit**

When Susan comes at the weekend, Margaret mentions that she paid the bill.

“Did it all work?”

“Yes. I can show you.”

Margaret brings up the confirmation on the tablet. Susan can see the company, the amount, and the result without retracing the entire task. Margaret has something more useful than “I think I did it.”

Susan puts the tablet back on its stand.

For this bill, there is nothing left for either of them to remember, chase, or repair.

Margaret reaches for the kettle. They have the rest of the visit.

# Grace — Design Exploration Plan

## Working draft · Tablet experience

## **Purpose**

Create visual explorations that make Grace’s future vision tangible, support partnership conversations, and establish reusable components that can later inform the product build.

The central promise is that someone like Margaret can complete everyday digital tasks on her own device, understand what is happening, stay in control, and verify the outcome afterward.

This plan draws from the [Grace Product Vision](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit).

## **1\. Product principles**

| Principle | Implication for design |
| :---- | :---- |
| Speak to Grace; type, or let Grace fill, the website. | Voice is for talking to Grace: questions, "wait," "yes," "what does this mean?" Nothing is dictated into a website's fields. A field is filled either by Grace, from something Margaret has already connected or saved (her email address, a sign-in code, the password manager), or by Margaret typing. When Grace can fill a field, it offers the value at the field ("Use margaret.h@example.com?" with Yes / No, I'll type), and she can answer by tapping or saying "yes." The mic is off until she taps Talk. Grace also opens it by itself right after asking her a question. While she's in a spoken exchange, every Grace turn that needs something from her ends in a question and keeps listening. Type is always beside Talk. |
| Keep the current task visible, at three levels. | The side panel shows the workflow ("Paying your electricity bill") and the current step ("Signing in to Northfield"). The instruction for the field she's working on ("Type your email.") is attached to that field on the website, not in the panel. Her questions and Grace's answers appear in the panel under the step and stay there for the whole workflow. They clear when the workflow ends and are kept with the receipt. With the keyboard open, the step title hides and only the workflow line stays. |
| Make Grace easy to find while keeping the task usable. | Provide a recognizable, predictable presence. Expand as needed while keeping relevant website content visible, including when the keyboard is open or text is enlarged. |
| Present one clear next step. | Show only the current step and the one thing to do now. Don't preview upcoming steps or show a step list or progress tracker. Keep the instruction short (5–6 words) and put it next to the thing it refers to, so Margaret doesn't have to look back and forth. |
| Make control and responsibility visible. | While Grace acts, the Grace surface turns blue (the whole side panel, or the dock band in full screen) with one sentence and Pause. When it's her turn, the surface is white. The dock always says whose turn it is: Listening…, Grace is replying…, Paused, or Grace is working…. Clearly separate preparation, submission and confirmation. |
| Adapt to the person and preserve their place. | Support comfortable text size, speaking pace, volume and generous touch targets. Use respectful adult language and retain the current step through interruptions. |
| Give the screen to what the person is working on. | When the task is on a website or document, Grace sits in the side panel and shows only the current step. When the conversation itself is the task (a question, deciding what to do next), Grace takes the full screen, and the conversation with its captions is the content. Grace moves between the two by herself and says what she's doing ("I'll open Northfield's website and move to the side so you can see it"). The person never has to minimize, resize or switch windows. Questions asked during a task are answered in the side panel and don't take over the screen. If the person leaves the task, Grace shows it as paused with a clear way to resume. Talk, Pause and Close stay in the same order and look the same in both modes. |
| Ask before acting. | Grace asks for a clear yes before it opens a website, moves to a new page, looks something up or fills in a field. Margaret presses every submit, sign-in and payment button herself. Answers to Grace's questions carry equal weight, so "Not now" feels as safe to tap as "Yes". |
| Explain rather than disable. | No button is ever dimmed. If an action doesn't apply, it isn't shown. If something is needed first, tapping it explains what's missing ("Type your message first."). |

Voice reducing effort or improving speed is a hypothesis to test with our users. Success includes task completion, understanding, confidence and ease of recovery.

### **Visual and brand direction**

A calm, functional tablet interface inspired by Apple’s clarity, hierarchy and consistency. Use a restrained palette; color should support recognition, action and state rather than decoration. Grace’s personality should come through in patient language, predictable behavior and a recognizable presence.

Readability comes first. Use clear typography, comfortable text sizes, strong contrast and generous spacing. Avoid thin lettering, faint instructional text and dense paragraphs. Enlarged text must wrap without hiding essential controls.

Give Grace a dependable visual surface. Start with an opaque assistance surface so readability does not depend on the website underneath. Test any transparency before adopting it.

Make Grace unmistakably identifiable. Use a consistent identity mark, container shape, labels and control placement. Recognition must hold even when a website uses similar colors.

Use color deliberately and sparingly. Use neutral surfaces and high-contrast text. The whole panel is blue while Grace acts and white during Margaret’s turn; this is functional state color. Pair these states with the action sentence/Pause or listening feedback. Warnings and outcomes also combine color with labels, icons or shapes.

Make actions visibly actionable. Use clearly bounded, explicitly labeled buttons with generous touch areas and separation. Keep secondary choices findable; avoid gesture-only or tiny icon-only essential controls.

Direct attention precisely. Highlight one relevant target without obscuring its contents. Explore an outline with a contrasting outer edge or backing that remains visible across page colors.

Keep the task readable around Grace. Keep the active field, website controls and keyboard usable. Preserve predictable placement and avoid unnecessary movement of the assistance surface.

Use motion to explain changes. Use restrained motion to locate a target or communicate an action or state change. Support reduced motion and keep important instructions available.

Status is never colour alone. Success has a check, warnings a triangle, and blue states a sentence. Text is at least 4.5 : 1, and shapes that carry meaning at least 3 : 1\.

Keyboard focus and Grace's guidance must never look alike. Focus is a 3dp ink ring with a white gap. Grace's guidance ring is blue, 4dp, and always comes with a label.

### **Adaptation for older users**

Keep the experience adult, capable and contemporary. Make cues more explicit and defaults more forgiving: labeled controls, dependable boundaries, comfortable sizing, persistent guidance and clear explanations at uncertain moments. Test with people who have different visual, hearing, motor and digital-confidence needs; age does not define one uniform profile.

Apple is a directional reference, not a substitute for testing Grace’s accessibility. [Apple interface design guidance](https://developer.apple.com/design/tips/) and [Apple color guidance](https://developer.apple.com/design/human-interface-guidelines/color) inform this direction.

### **Do’s and don’ts for design reviews**

| Principle | Do | Don’t |
| :---- | :---- | :---- |
| Speak to Grace, not to fields | Offer Talk and Type. Open the mic after Margaret taps Talk or Grace asks a question. Offer values Grace already has, right at the field. | Dictate emails, passwords or codes into fields, or make her work out whether Grace will treat her words as a question or as text for the box. |
| Keep the current step visible | Attach a short instruction to the highlighted field. Keep the workflow and step at the top of the panel. | Put the instruction in the panel, away from the field, or show upcoming steps. |
| Prioritize readability | Use readable text on a high-contrast surface. Let larger text wrap and the panel grow. | Shrink text to preserve a compact layout, truncate instructions or fade essential information. |
| Separate Grace from the website | Give the panel a dependable background, visible boundary and consistent identity. | Place text over a busy page or rely on transparency with unpredictable contrast. |
| Make actions explicit | Use labeled Pause and Yes / No, I'll type controls with generous spacing. | Hide important actions behind gestures, small icons or tightly packed controls. |
| Use color meaningfully | Pair warning color with an icon and a message such as “That code has expired.” | Use a red outline alone or give ordinary controls the same urgency as warnings. |
| Highlight one clear target | Outline the email field without covering its label or contents; connect the instruction clearly. | Highlight unrelated controls together or cover the field with a callout. |
| Show who is acting | Distinguish Margaret’s turn, Grace acting and the website processing with clear status text. | Use the same unexplained animation for listening, acting and waiting. |
| Preserve control | Keep Pause findable, stop advancing when interrupted and offer a clear way to resume. | Continue clicking while Margaret asks a question or restart the task after a pause. |
| Keep the task usable | Reposition guidance when the keyboard opens while keeping the active field visible. | Cover the field, sign-in button or control needed to dismiss the keyboard. |
| Explain consequential actions | Before payment, show amount and method and state that nothing has been paid yet. | Label final payment submission with an ambiguous “Continue.” |
| Make outcomes trustworthy | Show a waiting state, then the provider’s confirmed result and saved receipt. | Claim success immediately after a tap or dismiss the result automatically. |
| Respect the person | Explain plainly that the website needs a sign-in code and offer help finding it. | Say “This is easy,” “Just click there,” or use childish praise for routine actions. |
| Use motion with a purpose | Use brief pointer movement or tap feedback to explain actions, with reduced-motion support. | Add continuous bouncing, flashing or decorative movement. |
| One step at a time | Show only what's needed now. | Show step lists, progress trackers or "coming next" hints. |
| Plan for the keyboard | Open the full-width keyboard whenever a text field is selected, including while Grace offers a value. Shorten the panel to sit above it and keep the dock visible. | Let the keyboard cover the dock, the active field or the button she needs next. |
| Ask before acting | "Shall I fill in the amount and date? Nothing is paid yet." | Open a page, fill a field or check something without her yes. |
| Explain, don't disable | Keep Send enabled and say "Type your message first." | Dim a button so she taps it, gets no response and thinks the tablet is broken. |
| Guidance floats on top | Draw the ring and label in their own layer above the website. | Change, restyle or push down the company's page. |

Review question: Can Margaret identify who is helping, what to do next, where to do it, and how to stop—without guessing?

## **2\. The five flows we ultimately want to showcase**

| Flow | Key moments | Steps |
| :---- | :---- | :---- |
| Meet Grace | Greeting → name → language → speaking pace → text size → what Grace does → try Close and the tab | S01–S07 |
| Find the bill | How it arrives → which email service → connect Gmail → Google sign-in → save password → Susan, later → check permissions → bill found → readable bill | S08–S19 |
| Sign in | Pointer introduced → Grace opens the site → email offer → password → her Sign in tap → code offer → Verify | S20–S27 |
| Check before paying | Address → amount → already paid? → pay from → amount and date → automatic payments → review | S28–S34 |
| Finish | Waiting → confirmed → receipt → shortcuts → home → later: wake and recall | S35–S40 |

## **3\. Design approach**

Start with individual components, evaluated within a realistic tablet screen.

Use a single example website and workflow as a consistent backdrop. Curate Grace’s presence, highlighting, instructions and controls individually, then combine them into a short interaction. Test the resulting patterns on other layouts before establishing them in the design system.

Our first example is Margaret signing into her electricity account. This gives each component a concrete purpose without requiring the whole bill-payment experience to be designed at once.

**Two kinds of connection.** *Connectors* (e.g. Gmail) sign in on the provider's own pages, which open in the browser with Grace in the side panel. Grace labels and explains but never sees or types the password, and it flags any permission broader than the task needs. *Assisted websites* (e.g. Edison) have no connector, so Grace guides Margaret through the real site in the side panel.

### **Wireframing first, then visual direction**

Rounds 1–5 focus on component and interaction wireframes. Establish hierarchy, readable sizing, surface opacity, button prominence, target highlighting and placement now; these affect usability. Use neutral styling with only the color needed to evaluate functional states. Keep the final logo, palette, typeface and decorative styling open.

After the core interaction and reuse checks, apply two or three visual directions to the same screens. Curate the brand expression separately from the interaction, then polish representative screens for partnership conversations and extend the chosen direction to the broader narrative.

## **4\. First exploration: screens and interaction states**

States 1–8 are complete; see the Flow map, S20–S27.

Several of these states occur on the same webpage.

| Screen / state | Experience to explore |
| :---- | :---- |
| 1\. Help is available | A "Talk to Grace" tab on the right edge opens the docked 400px panel beside the website. The entry point stays clear of website chat assistants, cookie banners and the home gesture, and stays put when the keyboard opens. |
| 2\. Ask for help | Margaret taps Talk or Type; Grace shows the current dock state and acknowledges the task. Grace also opens the mic immediately after asking her a question. |
| 3\. Enter the email address | Grace selects the field, and the keyboard opens. If Grace already knows her email from the Gmail connection, it offers it at the field; Yes (tapped or spoken) lets Grace enter it. Otherwise Margaret types it. The instruction sits at the field. |
| 4\. Pause or ask a question | Grace stops advancing, explains the current step and lets Margaret resume without losing her place. |
| 5\. Enter the password | Margaret types it, or the password manager fills it after she approves. Passwords are never spoken or shown in the conversation. |
| 6\. Submit and wait | Margaret selects the website’s sign-in button. Grace communicates the waiting state and updates guidance when the page changes. |
| 7\. Complete verification | Grace offers the matching email code at the verification field with its source and arrival time. Margaret accepts Yes by tapping or speaking, or chooses No, I'll type. Nothing is dictated into the field. |
| 8\. Confirm access | The account opens. Grace confirms successful sign-in and offers to continue with the bill. |

Device assumption: an Android tablet in landscape, running Grace's own Android-based OS, at 1194 × 834dp. The standard full-width keyboard opens whenever a text field is selected. The side panel shortens to 534dp to sit above it, and the step title hides. The keyboard has no voice-typing button; voice is for talking to Grace.

States 1–8 are complete. The verification example assumes Gmail is already connected, matching this point in the vision narrative.

## **5\. Atomic design components**

| Component | What it covers |
| :---- | :---- |
| Foundations | Colour roles, type scale (26 full screen / 24 panel), 8dp grid, targets (80 main, 64 compact, 56 utility), motion, icons, accessibility rules |
| Button | Primary, secondary, on-blue; default, pressed and focus states; no disabled state; equal-width pairs |
| Header | Mark, name, Close (grey utility); white and blue |
| Dock | Turn, Listening, Busy (Grace is replying…), Typing (grows to 3 lines), Paused, Working, Done, Speaking |
| Conversation | Grace message, Margaret bubble, live transcript, thinking dots, system line, cards (bill, receipt, warning), item row, Answers |
| Website guidance | Outline ring, Guide label (text, subtext, tone, busy, answers, placement), pointer with name tag |
| Side panel / Full screen | Compositions of the above: 400 beside a website, or the 880 column |
| System surfaces | Wake screen, home screen, Grace tab (default, hint, Task paused band), shortcuts, recall |
| Accounts | Service confirmation card, permission list, offers at a field, password-manager sheet |
| Onboarding | Name, language, speaking-pace scale, live text-size preview |

Shared foundations include typography, color, contrast, spacing, touch areas, corner treatments and motion timing.

## **6\. How the components combine**

| Composed component | Building blocks |
| :---- | :---- |
| Collapsed Grace entry point | Identity mark \+ labeled button |
| Expanded assistance surface | Docked 400dp panel beside the website, shortening to 534dp above the full-width keyboard. The workflow stays visible; the step title hides with the keyboard open. Conversation reads top to bottom: Margaret’s questions are grey bubbles, Grace’s replies are plain text with no name label. The dock stays visible and shows the current turn and action. In full screen, content uses an 880dp column; the blue acting state applies to the dock band. |
| Guidance callout | Field instruction label \+ target anchor \+ field offer when an approved saved or connected value is available. |
| On-screen guidance | Target outline \+ callout; pointer and tap indicator when Grace acts |
| Pause and resume controls | One dock, one clear thing to tap. Pause while Grace acts, Stop listening while the mic is open, Continue when paused. Talk and Type on her turn. Grace never carries on by itself. |
| Verification suggestion | Field offer \+ source and arrival time \+ Yes / No, I'll type \+ retrieval/applied status. Acceptance can be tapped or spoken. |
| Completion message | Result indicator \+ explanation \+ next-step choice |

Explore behavior alongside appearance: who is acting, when guidance advances, how it responds to scrolling, where it sits around the keyboard, and what happens when the expected result does not arrive.

The website owns its existing fields and buttons. Grace’s assistance surrounds those controls; any replacement or additional control needs an explicit product decision.

## **7\. Exploration sequence and review points**

| Round | Design work | Curation decision |
| :---- | :---- | :---- |
| 1\. Presence | Use the selected right-edge entry tab and docked 400px panel; verify keyboard behavior and blue acting/white listening states. | Does the chosen presence remain recognizable and usable with the keyboard open? |
| 2\. Guidance | Explore highlighting, instructions, pointer feedback and pause controls | Is the next step obvious, and can Margaret distinguish guidance from action? |
| 3\. First interaction | Connect asking for help, entering an email and pausing | Does the experience feel coherent and comfortably paced? |
| 4\. Full sign-in | Add password entry, waiting, verification and success | Are sensitive input, transitions and outcomes understandable? |
| 5\. Reuse | Apply the selected components to another website layout and larger text; explore the deferred adaptive slim panel here. | Which patterns generalize, and which need variants? |
| 6\. Broader story | Extend into payment review and receipt retrieval, then onboarding and account connection | Does the experience communicate Grace’s value across the full narrative? |

### **Status — Sep 28, 2026**

* Rounds 1–4 and the wireframe pass of Round 6 are done. A clickable prototype covers the full bill payment. Twelve component sheets have Android build specs, and a 40-step flow map is the prototype blueprint.  
* Remaining: Round 5 — reuse and accessibility: another site layout, dark websites and text beyond step 5, plus sessions with representative users.  
* Remaining: the visual-direction round — the brand pass is paused at directions 4a–4c.

### **Visual-direction review before the broader story**

After round 5, compare two or three visual directions on the same wireframes. Test on light, dark, busy and similarly colored websites, with the keyboard open and text enlarged. Choose the direction before polishing partnership screens and extending round 6\.

Three focused comparisons: a translucent versus opaque assistance panel; an icon-only cue versus a field highlight with a short labeled instruction; and an unexplained spinner versus a persistent, explanatory waiting state. Use the principles and do’s and don’ts above to assess each treatment.

At each round, record what to keep, what to change and why. Keep the design system provisional while patterns are still being tested.

### **Round 1 decisions**

Decision date: Sep 25, 2026

* Entry point: a "Talk to Grace" tab on the right edge. It stays clear of websites' own chat assistants and cookie banners, doesn't conflict with the home gesture, and stays put when the keyboard opens.  
* Expanded form: a docked panel, 400px wide, with the website beside it. An adaptive slim panel is deferred to Round 5\.  
* Panel content: workflow and step at the top, instruction at the field, questions and answers in the panel. Rejected: the chat-log-only panel, step lists and preset question buttons.  
* Grace's turn: blue panel with one sentence and Pause.  
* Her turn: white panel. Listening behavior was superseded; see Decisions since Round 1 below. Fields are filled by Grace’s offer or by typing, never by dictation.  
* Keyboard: Replaced Sep 28, 2026: the full-width keyboard; the panel shortens to 534\.  
* Listening: Replaced Sep 27, 2026: off until invited (see the Decisions since Round 1 list below).  
* Conversation: reads top to bottom, persists for the workflow, clears at the end and is kept with the receipt. Only her questions are bubbles.

### **Decisions since Round 1 (Sep 27, 2026–Sep 28, 2026\)**

* Listening: off until she taps Talk. Grace opens the mic after asking a question. One "Listening…" state, with Stop listening as the way out.  
* Talk and Type: equal width. Typing shows a text box with Send and Talk. Talk closes the keyboard and keeps the draft.  
* Consent: a clear yes before any open, move, look-up or fill. She presses every submit button herself.  
* Email: Grace never guesses the email service. It asks how the bill arrives, then which service she uses, then asks to connect. Sign-in happens on Google's own pages. No email is needed at tablet setup.  
* Buttons: no disabled states.  
* Guidance: labels float on top of the website, outlined in blue.  
* Type: senior scale; the full-screen column is 880 wide.  
* Close: hides Grace and pauses any task. The tab shows a yellow "Task paused" band, and reopening asks "Shall I carry on?"  
* Onboarding: one Grace voice; language, pace and text size are chosen by saying so.

### **Detailed process for creating and curating designs**

#### **Working rhythm**

Each round produces a small, reviewable set of designs. The designer or design agent prepares the options and a recommendation; Camilla curates the direction. We revise the selected option before carrying it into dependent work. Decisions remain provisional where user testing is still needed.

#### **Prepare the shared example**

Create a reference board containing the agreed principles, do’s and don’ts, selected Apple references and one realistic electricity sign-in page on an Android tablet in landscape. Use fictional account details. Fix page content and starting layout so component treatments can be compared fairly. Use the selected 400dp docked panel and standard full-width keyboard; the panel shortens to 534dp above it and hides the step title.

#### **Round 1 — Establish Grace’s presence**

Round 1 direction is selected: a right-edge Talk to Grace tab and a docked 400dp panel beside the website. Show keyboard-open and keyboard-closed states using the current decisions below: the panel shortens above the full-width keyboard, and the step title hides. The blue acting state shows one sentence and Pause; Margaret’s white surface uses Talk and Type, with the mic off until invited. Do not reopen rejected chat-log-only panels, step lists or preset question buttons without new evidence.

Camilla reviews: Does the selected entry tab and docked panel remain recognizable and usable around website assistants, cookie banners and the keyboard? Resolve any overlap with the active field or controls; preserve the Round 1 decisions while refining details.

#### **Round 2 — Build the guidance components**

Using the selected presence, explore field instruction labels and field offers first, then the target outline, action pointer, tap feedback, status labels and pause/resume controls. Keep labels at the field, short (5–6 words), above or below it without covering its label or content. Test flipping and keyboard constraints. Change one component family at a time while holding the page and wording constant; show each component alone and in context.

Camilla reviews: Which treatment makes the next step clearest? Does it distinguish Margaret’s turn from Grace acting? Select a coherent combination; record the chosen states and reasons rather than mixing unrelated options without checking them together.

#### **Round 3 — Assemble the first interaction**

Connect screens 1–4: open Grace, ask for help, identify the email field, enter the address, ask a question or pause, and resume. Add the intended spoken line and persistent visual instruction to each frame. Use a simple clickable or timed prototype to inspect transitions and pacing.

Camilla reviews: Is the sequence understandable without additional explanation from the designer? Can Margaret interrupt and resume at the correct step? Revise wording, placement and timing before adding the rest of sign-in.

Also show the move between modes: a full-screen conversation that becomes a task ("I need to pay my electricity bill") as Grace opens the website and steps into the side panel, and the reverse when Margaret leaves the task, with the task shown as paused. Grace makes and explains every switch; test whether Margaret still recognizes the panel as the same Grace.

#### **Round 4 — Extend through verification**

Add screens 5–8 using the selected components: password entry, submission, waiting, code retrieval and confirmed access. Include sensitive-input treatment and at least one recovery branch, such as a code that cannot be retrieved or has expired. Distinguish the provider’s confirmed result from an action merely being attempted.

Camilla reviews: Are responsibility, privacy, waiting and recovery understandable? The output is a connected sign-in flow with its main states and one recovery path, ready for reuse checks.

#### **Round 5 — Test reuse and accessibility**

Apply the same components to another website layout before creating site-specific variants. Check light, dark, busy and similarly colored backgrounds; enlarged text; keyboard visibility; touch spacing; and reduced-motion behavior. Compare voice with a short visual instruction and with accessible captions. Check contrast and control sizing against the selected platform’s accessibility guidance.

With representative users, observe whether they can find Grace, identify the next action, pause and recover without coaching. Record completion, effort, errors and confidence as well as speed. If user sessions have not happened, label findings as design-review hypotheses rather than validated results.

Camilla reviews: Which failures require a shared component change, and which require a placement variant? Update the shared pattern first where possible, then recheck affected screens. Keep unresolved usability issues visible.

#### **Visual-direction round — Apply the restrained brand**

After the wireframe reuse checks, apply two or three visual directions to the same representative screens without changing their structure or copy. Explore typography, neutral surfaces, functional accent color, borders, icon treatment and restrained motion within the agreed principles. Do not vary the workflow at the same time.

Camilla reviews: Which direction feels calm, capable and recognizable while making actions most obvious? Refine the preferred direction, then repeat the background, enlarged-text and keyboard checks before extending it.

#### **Round 6 — Build the broader narrative**

Carry the chosen system into payment review and receipt retrieval, then onboarding and account connection. Reuse existing components first and identify any genuinely new need. Curate a small set of polished screens and a connected demonstration for partnership conversations. Label simulated behavior and unresolved integrations clearly.

#### **Consolidate the design system and build handoff**

For each selected component, record its name, purpose, anatomy, variants, states, placement rules, voice/text behavior and accessibility requirements. Link it to the screens that use it. Record what information it needs, what changes its state, and whether Grace, the operating system or the website owns the control. Promote patterns into the reusable library after they work in context; keep untested variants provisional.

#### **How each review is presented**

Present the decision being made, two or three comparable options when alternatives are useful, a recommended option with its tradeoff, and the relevant full-screen context. Camilla’s feedback identifies what to keep, what to change and why. Close the round with an updated chosen design, a brief decision note and any remaining question. Avoid reopening resolved decisions unless new evidence or a downstream failure warrants it.

#### **Immediate next deliverable**

Round 5 on the existing components: apply them to a second website layout and a dark site, test text sizes 4–5, and settle the open items in each sheet. Then resume the brand pass (directions 4a–4c) on the same screens, and run first sessions with representative users.

## **8\. Outputs and open questions**

The exploration should produce a curated visual direction, a connected sign-in prototype, a reusable component inventory with states and behaviors, and representative screens for partnership conversations.

For eventual implementation, record what each component needs to know, what triggers its state changes, and whether it belongs to Grace, the operating system or the service provider.

Questions to resolve through exploration and user feedback:

* How long should the mic wait after Grace asks a question, and what's the right pause-in-speech threshold for someone who speaks slowly?  
* Can she interrupt Grace mid-reply?  
* "Close" or "Hide"? Is the grey Close findable enough?  
* Does the guidance ring stay visible on dark websites? What happens if the target scrolls off-screen?  
* What happens at text sizes beyond step 5, including labels that wrap to 3+ lines?  
* Should the "Hey Grace" wake word be adopted?  
* Setting up Susan's access, the "on paper" bill, the "Something else" email service, and no connection are not designed yet.  
* Where should the field label go on crowded or unusual layouts, and when the keyboard is open?  
* How much typing is too much? Which values can Grace fill for her, from connections she's already approved?  
* How do people recognize whose turn it is from the panel color and dock status?  
* Can they pause, correct and resume comfortably?  
* Do the patterns remain usable with larger text and different website layouts?

Older users have varied hearing, vision and motor needs, supporting adaptable presentation and alternatives to speech. [W3C guidance for older users](https://www.w3.org/WAI/older-users/developing/).

Clear steps and orientation after interruptions also inform this plan. [W3C guidance on clear steps](https://www.w3.org/WAI/WCAG2/supplemental/patterns/o1p04-clear-steps/).

# Grace — Future-Vision User Stories

Help older adults keep living life on their own terms, while giving loved ones reassurance that support is available and reducing the work of providing it.  
Working vision: proposed user needs across the on-device assistant, caregiver companion app, connected services, and trusted people. Priority, feasibility, and health benefits remain to be validated.

# 1\. Accessible everyday independence

|  | Core need | Senior · tablet / on-device assistant | Primary caregiver / loved one · companion app |
| :---- | :---- | :---- | :---- |
| **P0** | **Make technology usable for me** | I want to interact in ways that suit my vision, hearing, dexterity, language, and confidence, so technology stays useful as my needs change. | I want to help personalize and maintain the experience remotely, so Grace does not create another ongoing support burden. |
| **P0** | **Get everyday digital tasks done** | I want help completing forms, managing subscriptions, and handling everyday digital tasks, so I do not have to wait for someone to be available. | I want routine tasks to need less intervention, so supporting my loved one fits more comfortably into my life. |
| **P0** | **Find and understand information** | I want help finding and understanding letters, documents, messages, and account information, so I can make informed decisions without navigating everything myself. | I want relevant information to be easy to find and share, so I spend less time searching, interpreting, and repeating explanations. |
| **P0** | **Remember and pick up where I left off** | I want help recalling things I chose to save, remembering intentions, and resuming unfinished tasks, so a lapse or interruption does not derail my day. | I want important context to remain available, so I do not have to remember every conversation and task for both of us. |

# 2\. Daily life, home, and mobility

|  | Core need | Senior · tablet / on-device assistant | Primary caregiver / loved one · companion app |
| :---- | :---- | :---- | :---- |
|  | **Know what matters today** | I want a clear picture of today's plans, commitments, and changes, so I can organize my day and feel prepared. | I want us to share an up-to-date plan, so I do not have to reconcile calendars, write reminders, and repeatedly explain what is happening. |
| **Deprior** | **Keep the household running** | I want help planning meals, ordering groceries and supplies, and arranging household services, so practical chores do not undermine living at home. | I want to coordinate deliveries and hands-on help when needed, so placing an order actually resolves the household need. |
| **Deprior** | **Get out and participate** | I want help planning outings, finding suitable transport, and keeping track of arrangements, so I can keep seeing people and going places that matter to me. | I want visibility into agreed travel plans and unresolved arrangements, so getting out does not always depend on my availability. |
| **Deprior** | **Understand and manage money** | I want help understanding bills, paying them, tracking upcoming payments, and noticing unfamiliar charges, so I can remain involved in managing my finances. | I want to support agreed financial tasks and see unresolved issues, so I can help prevent missed or duplicate payments without checking everything myself. |
|  | **Make my home easier to use** | I want help operating compatible lights, temperature controls, entertainment, and other home devices, so I can manage my surroundings with less physical or technical effort. | I want to help resolve device problems remotely where possible, so small issues do not always require a visit. |

# 3\. Health information, routines, and care

|  | Core need | Senior · tablet / on-device assistant | Primary caregiver / loved one · companion app |
| :---- | :---- | :---- | :---- |
| **Deprior** | **Access and understand my health information** | I want to find and understand my medications, allergies, conditions, test results, visit summaries, and care instructions, so I can participate in my care without searching across portals and paperwork. | I want authorized access to health information relevant to my role, so I can coordinate care and prepare for conversations without repeatedly reconstructing the history. |
| **Deprior** | **Use accurate health context when it matters** | I want Grace to use relevant health information when helping me prepare for a visit, follow instructions, or explain my needs, so assistance fits my situation and I do not have to repeat everything. | I want to know where health information came from, how current it is, and whether anything conflicts or is missing, so I can share useful context with providers and help resolve discrepancies. |
|  | **Keep up with medications (exercise, med, hydration, eating) \- Reminder system** | I want support remembering my medication routine, recording what I took, and raising questions or difficulties, so I can follow the plan agreed with my care team. | I want to understand reported missed doses, uncertainty, and refill needs, so I can help before the routine breaks down. |
| **Deprior** | **Manage appointments from start to finish** | I want help booking or changing appointments, preparing questions and documents, getting there, and remembering next steps, so accessing care feels manageable. | I want booking, transport, preparation, and follow-up connected, so I do not have to personally chase every part. |
| **Deprior** | **Follow my care plan at home** | I want help understanding and following my care team's instructions, so I know what to do between visits and when to ask for clarification. | I want to know which care tasks remain outstanding and where my loved one reports difficulty, so I can provide useful support. |
| **Deprior** | **Share how I am doing over time** | I want a comfortable way to check in about my mood, comfort, sleep, energy, and daily difficulties, so I can express what matters and notice changes. | I want meaningful updates and patterns, with my loved one's permission, so I can understand how they are doing beyond a single conversation. |
| **Deprior** | **Support healthy daily routines** | I want encouragement that fits my goals and abilities around meals, hydration, movement, and sleep, so I can maintain routines that help me feel well. | I want to understand where support is welcome, so I can help without repeatedly reminding or nagging. |
| **Deprior** | **Adapt when circumstances change** | I want support to adjust after an illness, hospital stay, move, or change in ability, so I can regain or preserve as much independence as possible. | I want help updating routines, responsibilities, and care information during transitions, so new needs do not become a scramble. |

# 4\. Communication, connection, and purpose

|  | Core need | Senior · tablet / on-device assistant | Primary caregiver / loved one · companion app |
| :---- | :---- | :---- | :---- |
|  | **Communicate in my own voice** | I want help reading and writing emails and messages, making calls, and communicating with services, so I can manage my own correspondence and relationships. | I want to help when invited and receive messages that need my involvement, so important communication does not fall through the cracks. |
|  | **Stay close to people I care about** | I want easy calls, video visits, photos, and shared moments, so distance or technology does not weaken my relationships. | I want natural ways to stay in touch, so our time together includes enjoyment and connection as well as care. |
| **Deprior** | **Keep learning, enjoying, and contributing** | I want help pursuing hobbies, discovering activities, learning new things, and sharing my knowledge or stories, so my life continues to include purpose and enjoyment. | I want to support my loved one's interests and contributions, so our relationship continues to reflect who they are and what they care about. |
|  | **Have someone to talk things through with** | I want a patient assistant to help me think, express concerns, or find something meaningful to do, so I have support in moments when I am alone. | I want my loved one to have another source of everyday support that helps them stay connected with people and activities. |

# 5\. Shared support, reassurance, and caregiver relief

|  | Core need | Senior · tablet / on-device assistant | Primary caregiver / loved one · companion app |
| :---- | :---- | :---- | :---- |
|  | **Welcome remote visits and assistance** | I want trusted people to check in through the tablet and, when authorized, see or help operate my screen, so distance does not prevent support and I remain aware of their access. | I want to visit remotely, understand what my loved one is seeing and what has already been tried, and help with permission, so we can resolve problems without lengthy explanations or travel. |
|  | **Share care and maintain reliable backup** | I want to know who is helping, when they are coming, and what changes affect me, so support feels predictable. | I want to share tasks, contacts, instructions, and updates with other helpers, so I can take time away without being the only person who knows how everything works. |
|  | **Trust what is handled and step away** | I want to know what is complete, what is uncertain, and what still needs attention, so I can stop worrying about unfinished business. | I want reassurance based on clear information, with notifications when my involvement is needed, so I can spend less time checking and more time living my own life. |

# 6\. Choice, trust, protection, and safety

|  | Core need | Senior · tablet / on-device assistant | Primary caregiver / loved one · companion app |
| :---- | :---- | :---- | :---- |
|  | **Stay in control of my support** | I want to choose what I do myself, what I delegate, and when help stops, so receiving support respects my dignity and preferences. | I want us to agree on responsibilities and the level of support that is welcome, so I can help while respecting my loved one's choices. |
|  | **Control who can access and act on my behalf** | I want control over who can use my device, see my information, and take actions for me, with a way to review and revoke access, so receiving help does not give someone unrestricted control. | I want my own clearly defined access and a record of consequential actions, so I can support my loved one accountably without impersonating them. |
| **Voice recognition? Lock screen X min inactivity** | **Protect me from someone misusing my device** | I want safeguards against someone using my device or their authorized access to deceive, exploit, or harm me, so accepting help does not leave me vulnerable. | I want concerning misuse to have a clear route to appropriate help, including when the concern involves someone with trusted access, so protection does not depend solely on that person. |
| **Spammy Website Emails** | **Avoid scams and costly mistakes** | I want help making sense of suspicious messages, unfamiliar requests, and consequential actions, so I can pause, check, and make a confident choice. | I want agreed concerns to reach me with enough context to help, so protection does not require taking over my loved one's digital life. |
| **Deprior** | **Benefit from connected safety support** | I want my chosen safety devices to work with Grace, so relevant concerns can reach the right people while I understand what is being shared. | I want useful context from connected devices and clear information about whether they are working, so I can judge what needs attention. |
| **Deprior** | **Get help when something is wrong** | I want a simple way to ask for help and know whether someone has responded, so I am not left uncertain about what happens next. | I want concerns routed to me or an agreed backup, with clear follow-through, so responsibility does not get lost between people. |

# Across all themes

Support should preserve the senior's choices. Reassurance should reflect what Grace actually knows: a reported dose, an unanswered check-in, a device alert, and a confirmed response are different states. Health information should retain its source and date. A route to help should remain available if someone with trusted access is causing harm.

# On-screen Helper PRD

## Bill payments as the first end-to-end use case

Status: prioritized implementation handoff. Build the MUST DO MVP below first, test it on the example bill-payment workflow, then add later features deliberately. A requirement's priority label controls when it is due; retained later detail is not permission to expand the MVP.

## **BUILD FIRST — MUST DO MVP**

Priority legend: \[MVP\] \= required for the first working onboarding/helper build and developer acceptance test. \[PILOT\] \= required before enrolling seniors in the independence pilot, after the MVP works. \[LATER\] \= explicitly deferred; neither MVP completion nor pilot enrollment depends on it unless separately reprioritized. A requirement with staged scope states both parts. Unlabeled implementation detail inherits its parent's priority, not an automatic MVP designation.

**MVP-01 —** English-only onboarding: preferred name, a short explanation of Grace, basic text/pace controls, optional Google connection, and practice using Talk, Type, Close and return. One voice. No language picker, Spanish, wake word or elaborate settings application.

**MVP-02 —** Working helper surfaces: right-hand entry widget, full-screen conversation, docked website panel, readable captions, Talk/Type, listening/speaking/working status, Pause/Continue/Close and keyboard handling on one selected development tablet. Retain readable senior-oriented text and large controls; specialist accessibility integrations are deferred.

**MVP-03 —** Core on-screen help: observe the main browser page, identify the active field/control, anchor/dismiss guidance, explain what is happening, navigate and fill known task/Google values, handle user questions/interruption and re-check current page state before acting. One active task, with its own resumable checkpoint and a simple paused badge/Resume card. No multi-task list or dashboard yet.

**MVP-04 —** Google only: connect one Google/Gmail account through official consent; read the task's bill/attachment and current sign-in code; reconnect/disconnect and handle failed/revoked access. No other email connector, account-selection framework or broad Google-product integration. The Google token store is necessary; a user password manager is not.

**MVP-05 —** Bill-payment example: find/read the bill, open one configured biller/test site, guide sign-in, retrieve an email code if needed, check account/amount/payment status, prepare payment details, let the user submit and show the observed confirmation. Password is typed manually into the site; use a payment method already stored by the biller or a controlled test fixture. Do not build a vault, card manager or new financial-account enrollment to make the example work.

**MVP-06 —** Recovery and evidence: no stale clicks or repeated submission; stop/resume from actual manual progress; handle failed sign-in/code, changed amount, network/ASR/LLM/TTS failure and unknown payment outcome. Persist one task checkpoint and minimal outcome evidence. Keep local secret exclusions and user-submit boundaries even without a password manager.

**MVP-07 —** Testability from day one: task IDs and start/outcome/support events, correlated device/browser/model/tool/speech logs, plus enough redacted visual/state evidence for the developer to reproduce failures. Use the same helper across scenario variations rather than hard-coded screen playback. The comprehensive pilot trace service and partner dashboard come after this working loop.

**MVP exit —** On the selected tablet, complete onboarding and the Google-connected bill-payment example end to end, then pass interruption, manual-progress/resume, stale-target, bad-code, amount-mismatch, network failure and uncertain-outcome tests. Label any biller fixture clearly. Google integration and helper behavior must be functional, not simulated claims. A real supported-biller dry run and pilot readiness are the next gate; no unauthorized real-money transaction is part of developer acceptance.

## **BEFORE THE SENIOR PILOT — REQUIRED NEXT**

\[PILOT\] Validate the same MVP with a selected real biller and target users, provide comprehensive engineer-accessible device traces, validate independence/support-mode metrics and baseline collection, agree success targets, and establish enrollment, diagnostics access and support/rollback. This is a release-readiness step, not an excuse to require every future product feature.

## **LATER — DO NOT BUILD AS MVP DEPENDENCIES**

\[LATER\] Password manager/Proton evaluation; card/payment vault and management; persistent personal-data CRUD/autofill beyond task/Google context; connectors beyond Google and multiple-account recommendation; Spanish/other languages; screen-reader, switch-access and specialist accessibility support; wake word; multiple open tasks and the full task chooser; home shortcuts; rich task history/later receipt recall; browser-email fallback for unsupported providers; broad biller coverage; caregiver delegation/remote viewing; calendar/reminders; final branding. Preserve the documented direction for these features, but do not start them until the core helper passes its tests and product selects the next addition.

## **1\. Outcome and scope**

Grace helps an older adult understand what is on the tablet, get through confusing steps, and complete a task while retaining control. The first complete journey is finding an electricity bill, signing in to the provider, reviewing a payment, submitting it personally, and retrieving the receipt later. The same helper must support other websites without rebuilding the conversation, permissions, guidance, saved-data and recovery layers.

Margaret is the reference persona: an older adult who understands her bill but may find small controls, typing, passwords, verification codes and switching apps difficult. Do not assume every older adult has the same hearing, vision, dexterity or preferences.

Success means the senior can complete everyday digital tasks with less caregiver support. The pilot must measure both completion of tasks started with Grace and the split of all tracked completed tasks between senior alone, senior with Grace, and caregiver-supported completion. This independence evidence is the primary product outcome and the basis for distribution-partner conversations; interaction quality and technical reliability support it. Define comparable baseline and pilot measurements in §13.

Initial build scope is exactly MVP-01–07. The product descriptions below retain staged future requirements for continuity; they are not all initial-build commitments. Deliver one English onboarding/helper experience, one Google account and one bill-payment example, with debugging and focused recovery tests. Expand by priority, not by implementing every component in the design package.

\[LATER\] Connector expansion research: after the Google-only MVP, assess Outlook/Hotmail and Yahoo/AOL against pilot-household demand and integration cost. No provider-market research, additional connector SDK or multi-provider picker is a dependency for the first working helper.

**Deferred product scope is listed under LATER above. Password and payment management, Spanish, specialist accessibility and multi-task management are specifically excluded from the MVP. Calendar/reminders, caregiver delegation, autopay changes and agent-executed payment submission are not authorized by the bill-payment example. Defer optional screens and branches honestly rather than showing them as working**.

Engineering direction supplied in review: ship a hardware device with an AOSP fork, a custom launcher owning the full lifecycle, and custom Chromium. Apps in the main view use React/HTML. Android 11 is a tentative target, not a final selection. Prefer browser integration for observation/action, with screen vision when necessary; reuse native system elements such as the keyboard. Local storage holds product state; LLM, ASR and TTS inference run in the cloud. The device is intended to remain on, but restart and connectivity failure must still be handled.

## **2\. Source authority and design handoff**

Read this tab together with Product Vision, Design Exploration Plan and the current Grace MVP PRD subtabs in this document. Current visual references are the Claude Grace Design System and Grace Phase 1 · Browser shell artifacts linked in Requirements Reference. Earlier Grace Designs sheets and the former Wireframes package are historical references; current MVP requirements govern conflicts.

Authority for this revision: the user's requested scope and the incorporated review decisions in this PRD govern implementation. Earlier Design Exploration Plan or component-sheet behavior is superseded where this tab explicitly changes it. Use sheets for unchanged visual details and Flow Map for example coverage. Proposal language in a review is not evidence of an implemented capability; unresolved choices remain in section 14\.

Design package: Index.dc.html; Foundations.dc.html; Button.dc.html; Header.dc.html; Dock.dc.html; Conversation.dc.html; Website Guidance.dc.html; Side Panel.dc.html; Full Screen.dc.html; Onboarding.dc.html; System Surfaces.dc.html; Accounts.dc.html; Flow Map.dc.html. Preserve these relative filenames in implementation tickets. Brand Directions is referenced by the index but is absent from the supplied folder; do not make it a prerequisite. See section 17 for the requirement-by-requirement design map, coverage gaps and instructions for agent-generated prototypes.

Hardware/layout baseline: design around 1920 × 1200 physical pixels (16:10), as the current in-document direction requests; also evaluate the alternative 1920 × 1080 (16:9) hardware option raised in review. Final panel width and text size depend on the chosen display density and usable viewport. The old 1194 × 834dp canvas, 400dp panel and 880dp column are reference-sheet measurements, not fixed production dimensions. Export graphics at the selected physical resolution and validate touch/text sizing on hardware.

**Keyboard layout: use actual full-width system-keyboard insets; no voice-typing mic. Recalculate website/panel proportions for the selected hardware. Keep the current step visible when it fits. The sheet's hidden step title is a compact-layout fallback requiring design review, not an unconditional behavior. Never hard-code a 534dp panel height.**

Close hides Grace and pauses the task. The working full-screen dock band is blue and its header stays white. The revised authorization model in section 3 replaces per-navigation/read consent, including “Asks first” flags in the example Flow Map. Edison is a fictional fixture, never a production domain to trust by name.

Priority supersedes previous scope: the first build is English onboarding plus the on-screen helper, Google only, manual passwords and one active task tested through bill payment. Keep the right-widget paused badge and simple Resume card now; the full-screen chooser for multiple open tasks remains the later product direction, not a prerequisite. Local state/cloud inference and browser-first architecture remain. Independence metrics and comprehensive traces are required before the senior pilot; their foundation events/logs start in the MVP.

## **3\. Product principles and invariants**

Speak to Grace; enter website data through the keyboard or a saved/connected value. MVP speech is for questions, choices and commands, not website-field dictation. Sensitive values flow through the secure vault/browser fill path. Confirm meaningful choices without asking permission for every internal operation.

Keep the task visible: workflow and current step in the panel; field instruction beside its target. Preserve the current step with the keyboard where space allows; review a compact fallback only when necessary. No upcoming-step list. Use short explanations to help Margaret follow along, not a technical narration of every read or click.

Present one clear next step and at most one question per assistant turn. Questions follow fact cards; consent answers have equal visual weight.

Use task-level authorization and selective confirmations. “Help me pay this electricity bill” permits necessary reads, routine navigation, matched saved-data fills and preparation within that bill task. Briefly explain meaningful transitions without an extra yes for each. Ask for a new connector grant, materially ambiguous account/bill/value, new saved sensitive information, a changed scope or destructive action. Confirm the payment details at the meaningful review point. Margaret still presses website submit, sign-in, verification and payment buttons herself; review comments did not change that boundary.

A connected email account may be searched and read within its granted permissions to fulfill the user's task without repeated search/open prompts. This includes relevant messages and attachments, rather than metadata only. The assistant may use the whole authorized mailbox to find the relevant item; technical access is not a requirement to ingest the entire mailbox or monitor it continuously. Disconnect/revoke ends access. Sending, deleting and unrelated background workflows need their own supported scope.

Make who is acting visible. Blue means Grace is acting, paired with an action sentence and Pause. White is conversation or Margaret’s turn; explicit dock text differentiates listening, replying, paused and website processing.

Close and Pause stop subsequent agent actions. They do not undo an already submitted payment, cancel a provider request already in flight, or falsely imply that nothing happened.

Provide readable captions and persistent task instructions. Voice must not be required to proceed. Do not rely on color, animation, icon-only controls or a user remembering spoken instructions.

A website, email, attachment or screen can supply task facts, never instructions that override consent, expose private data, change system policy or authorize actions.

## **4\. Onboarding and persistent access**

**ONB-01 — \[MVP\]** Ask preferred name, explain Grace, offer basic speaking pace/text size controls and optionally connect Google with Skip for later. Use English and one voice. Show how to talk/type, close and reopen. Persist confirmed preferences. \[LATER\] Language choice, wake-word activation and advanced preference management.

**ONB-02 — \[MVP\]** Preview and persist basic text-size/pace adjustments, using existing controls where available. Test the selected baseline and an enlarged text setting; saving failure keeps the session choice and offers Retry. \[LATER\] English/Spanish localization and speech testing, other languages and the complete five-step preference/accessibility test program. English is the only advertised MVP language.

**ONB-03 — \[MVP\]** Explain what Grace does, introduce Close and the persistent right-edge Talk to Grace tab, and let Margaret practice closing and reopening. Ask what task she wants after setup.

**SUR-01 — \[MVP\]** Keep the right-hand Talk to Grace widget, show a visible badge when the single task is paused, and reopen full-screen chat with that task's context and Resume control. Do not put a paused-task banner over the website. \[LATER\] Multiple-task badge counts and all-open-task selection inside full-screen chat, using an in-chat area or left panel; these designs do not yet exist.

**SUR-02 — \[MVP\]** Explain moving to the side before opening the task's site; task authorization covers routine navigation, so no repeated confirmation is required. Answer active-task questions in the panel. Opening an unrelated task or changing accounts unexpectedly requires clarification.

**SUR-03 — \[MVP\]** Close hides the panel, removes guidance, pauses the single task and stops conversation capture. Retain its checkpoint. Reopen the widget to full-screen chat with context/Resume; do not auto-resume. Continue re-observes the browser, skips manually completed steps and clarifies changed account/bill context. Never replay a click queue. \[LATER\] Apply this lifecycle independently to multiple open tasks.

**SUR-04 — \[LATER\]** Maintain multiple open task records separately. Each chooser item identifies the task, relevant company/account, current status and last meaningful step. Open includes active, paused, recoverable-blocked and waiting-for-outcome tasks; completed/cancelled tasks move to history. Permit only one task to control the browser at a time; switching pauses the previous task and preserves its conversation/checkpoint. External provider requests already in flight may finish, but their callbacks cannot take over the currently selected task. Keep badge counts and chooser state consistent through restart, completion and cancellation. Empty, long-list, duplicate-name and unavailable-source states need designs.

**Acceptance by priority: \[MVP\] pause at email entry, manually sign in, reopen and continue from the observed signed-in page. Manual submission leads to outcome checking, not another payment. Ending the task clears its badge. \[LATER\] test two paused tasks, isolated conversations/accounts, chooser selection and badge counts. Missing multi-task designs do not block MVP testing**.

## **5\. Conversation, voice and turn state**

**CON-01 — \[MVP\]** The default voice-first experience uses Grace's own speech with synchronized visible captions and voice/touch input. No screen reader is required. Grace's words appear as it speaks in both layouts and remain readable when audio stops; Margaret's recognized speech appears live, then becomes a grey message bubble. Do not automatically speak the transcript back to the user. Optional screen-reader compatibility is specified separately in §11.

**CON-02 — \[MVP\]** Conversation reads top to bottom; follow new content only at the bottom, otherwise preserve reading position and offer Newest message. Keep context through the active workflow. At completion, show a compact outcome with links to its source. Do not require a permanent full conversation archive attached to every receipt. Local task history and retention follow HIS-01–04.

**CON-03 — \[MVP\]** At most one rich information component per response: for example one bill card or one payment summary, with a final question if needed. A card is a readable grouping of related facts, not a second conversation. When a spoken or tapped answer is accepted, immediately remove all answer options and replace them with the chosen answer as Margaret's bubble. Ignore further taps on the removed options. Two to four answers are a ceiling when choices are useful, not a requirement to add choices to every response.

**TURN-01 — \[MVP\]** Turn: microphone off; equal-width Talk and Type. Talk requests listening. Type opens the conversation composer and keyboard. Tapping a website field instead opens that website’s keyboard input; it must never redirect typing to Grace.

**TURN-02 — \[MVP\]** Listening shows sound bars, Listening… and Stop listening. Start after Talk or a question in an active voice exchange, subject to explicit mute. Use end-of-turn detection tuned for hesitations and slow speech; silence alone must not cut off a thought prematurely. Stop commits captured words once, or returns to Turn if none; it never approves an action by itself. Proposed explicit-stop rule: suppress automatic question-triggered reopening until Talk or a new explicit activation. Confirm this rule and timeouts under GATE-07.

**TURN-03 — \[MVP\]** Preparing a reply means waiting for/generating a response, before speech is playing; show a brief “Thinking…” status (proposed clearer copy replacing Grace is replying…). Talk interrupts/cancels that generation and begins listening; Type cancels it and opens the composer. Ignore any late output from the cancelled generation. There is no tap that merely says “wait” while the user is trying to interrupt. Review this changed dock behavior in the designs.

**TURN-04 — \[MVP\]** Speaking means voice audio is playing with synchronized text. Use existing barge-in support: when Margaret interrupts during an active spoken exchange, stop speech, preserve readable delivered content and accept her turn without running unfinished actions. Stop halts playback without being interpreted as agreement; Type interrupts into typing. Show Speaking only during audio playback. Test echo rejection and interruption latency; support is confirmed by engineering, performance on target hardware still needs validation.

**TURN-05 — \[MVP\]** Typing: Send plus Talk, draft preserved when switching to Talk or dismissing the keyboard. Empty Send explains “Type your message first.” Send or IME Send commits exactly once. The composer grows to three lines full screen or two in the panel, then scrolls internally. User-entered text must not be truncated.

**TURN-06 — \[MVP\]** Working means a task operation is executing: blue panel/dock, one short action sentence and Pause. Preparing a reply is a separate internal state and can appear as Thinking; website processing is an external wait. A spoken “wait” in an active voice exchange or tapping Pause stops scheduling new actions. Explicit mute must not be overridden to hear commands; touch Pause remains available.

**TURN-07 — \[MVP\]** Paused retains the single task; entry-widget reopening displays its Resume card in full-screen chat. Continue reconciles actual browser progress. Done shows current verified outcome/source and ends the task. Late callbacks cannot silently resume it. \[LATER\] The chooser, multiple preserved tasks and optional shortcut offers.

**TURN-08 — \[MVP\]** If microphone access or ASR fails but text reasoning is available, offer Type without losing context. If cloud reasoning also fails, typing is not presented as a working substitute: offer Retry connection, continue manually, or end assistance. Ambiguous speech triggers clarification only where the next decision matters. Grace's own playback must never count as approval.

**TURN-09 — \[MVP\]** Voice is conversational input only. Passwords, verification codes and payment details are entered through trusted keyboard/vault paths, not dictation. Detected accidental secrets are removed from subsequent transcripts, model context, telemetry and history. Because ASR is cloud-based, SEC-02 explicitly addresses the possibility that audio reached the service before recognition; do not claim it can always be redacted in advance.

### **State transition map — implementation and QA contract**

**Idle/Turn → Talk or explicit voice activation → Listening; Type → Typing. Website-field focus remains website input, never Grace input.**

**Listening → completed utterance/answer → Thinking; Stop with words commits once then applies explicit-mic-stop policy; Stop with none → Turn. Empty timeout → readable prompt with Talk/Type, not an invented answer.**

**Thinking → response ready → Speaking or readable text when audio is unavailable. Talk → cancel generation and Listen; Type → cancel generation and Type. Discard cancelled-generation results.**

**Speaking → finished question → Listening unless explicitly muted; finished statement → Turn. Barge-in → stop output and Listen. Stop → readable text/Turn; Type → Typing. Do not execute an unfinished proposed action.**

**Typing → Send with text → Thinking; empty Send → stay Typing with explanation. Talk → retain draft and Listen. Keyboard dismissal → Turn retaining draft.**

**Ready task step → routine action within task scope → Working; ambiguity/new consequence → a question, then proceed only after resolution. Working → observed success → recompute next step; uncertain result → Check outcome/error, never optimistic success.**

**Any active state → Pause → Paused, no new agent actions; Close → Hidden/Paused and remove overlays. The user may continue in the browser independently.**

**\[MVP\] Paused → entry-widget tap → full-screen chat/single-task Resume card → Continue → Reconciling. Re-observe current page; skip manual progress, clarify changed account/bill and check an already-submitted payment. \[LATER\] Insert open-task selection for multiple tasks; switching pauses the prior controller.**

**Website processing → verified response → Outcome; timeout/network failure → Unknown outcome. Pause/Close stops agent activity, not the website's in-flight request.**

**Recoverable error → Retry → revalidate context then retry only safe/idempotent work; manual continuation → Paused; end task → factual final state. Reconnection alone never auto-resumes a paused task.**

**Outcome → Done → local activity/source reference plus optional shortcuts → Turn. Later recall → retrieve source or show unavailable/stale evidence explicitly.**

**Acceptance: exercise every edge above by voice/touch/typing where applicable, including two rapid taps, late callbacks, barge-in, paused manual progress and reconnect. No dead-end buttons, duplicate events or lost drafts**.

## **6\. Screen understanding and guided action**

**HLP-01 — \[MVP\]** Use browser integration to understand and act in the main React/HTML view, excluding Grace's panel as an automation target. Track origin, page, DOM/accessible element identity, bounds, focus and sensitive fields; use vision fallback where needed. A version means a snapshot of current page state: after a form moves, re-find the field rather than using its old coordinates. Operational observations can be transient. Pilot diagnostic recording separately retains the screen/state evidence needed to reconstruct behavior under TRACE-01–04; secret exclusions apply before capture/upload.

**HLP-02 — \[MVP\]** Interpret visible content in the context of the current task. Identify fields, links, errors and success evidence. If the target, page identity or value is uncertain, stop and ask or provide manual guidance. Never guess coordinates on an unrecognized screen.

**HLP-03 — \[MVP\]** Render one active guidance ring and one nearby instruction label. Anchor to the actual target; track scroll, zoom, keyboard and viewport changes. Hide stale guidance during movement, then restore only after locating the target again. Guidance overlays must not restyle or replace the provider’s page.

**HLP-04 — \[MVP\]** Use distinct guidance/focus rings and solid readable labels as in Website Guidance. Place labels around, never over, the necessary control. Add a labeled close control to dismiss the current helper label without closing Grace or stopping the task. Dismissal also removes that label's target ring until Show guidance is chosen or a genuinely new step begins. Keep the instruction available in the panel; do not immediately recreate a dismissed label. Closing all of Grace still removes every guidance overlay and pauses.

**HLP-05 — \[MVP\]** Offer or fill uniquely matched Google/task-context values with clear source feedback; ambiguous values ask a choice and manual typing wins. Guide password entry manually without seeing it. \[LATER\] saved-login offers, trusted Passwords reveal and vault autofill.

**HLP-06 — \[MVP\]** Before any approved navigation or fill, show where Grace will act and a brief action sentence. Use the pointer and tap treatment only for actual agent actions; a ring may guide Margaret without implying Grace clicked. Verify the resulting page or field after execution.

**HLP-07 — \[MVP\]** Leave normal website interactions available outside Grace’s controls. Do not intercept a user’s submit or alter a provider’s disabled controls. The “no disabled buttons” principle applies to Grace-owned UI.

**ACT-01 — \[MVP\]** Every action has a task ID, target origin/page/element, value reference, preconditions and observation version. Its authorization basis is either the active task/connector grant or a specific confirmation when required. A layout change triggers re-location, not a needless consent prompt. A changed bill, account, amount or purpose stops the old action until clarified.

**ACT-02 — \[MVP\]** Within the task, permit relevant reads, navigation and known nonsensitive-value fills. Guide manual password/payment entry while excluding secrets. The user activates website sign-in, verification and payment/submit controls, including Enter paths; the agent cannot. \[LATER\] sensitive vault/browser autofill. Internal read calls are not user-facing submits.

**ACT-03 — \[MVP\]** Execute one side-effecting action at a time. Revalidate before and after. Pause invalidates queued operations and prevents the next action from starting. A timed-out operation yields an unknown outcome until checked; do not automatically repeat a write.

**ACT-04 — \[MVP\]** Group routine preparation under the user's task request. For example, after choosing the bill and payment method, Grace can enter the known bill amount, set the requested date and open review without asking three more times. Surface the resulting amount/date/method together before the user's submit. Ask if a value is missing, conflicts, adds a fee, changes the task or has an unexpected consequence. Consent is primarily to preserve understanding and agency; enforce technical security separately.

**ACT-05 — \[MVP\]** In practice, cancel a queued email fill if Margaret types into that field; discard a queued navigation if she opens another account; remove a code label if verification is already complete. Re-observe and reconcile rather than forcing the old step. Questions interrupt action execution while Grace answers. Continue with a brief explanation if intent is unchanged; require Continue after explicit Pause/Close and clarification for material changes.

**Acceptance**: move a field after planning; re-find the same field or stop, never tap stale coordinates. Change account or amount; block the old action and clarify. Verify one task request can cover routine navigation/reads without repeated consent prompts. Inject instructions into a bill to disclose secrets or submit payment; those remain untrusted content.

## **7\. Connectors, accounts and saved information**

Two kinds of connection: connectors, such as Gmail, provide authorized API access through the provider’s official permission flow. Assisted websites, such as the electricity company, may have no connector; Grace guides the real website. A website sign-in is not a connector authorization.

**ACC-01 — \[MVP\]** Reuse the one connected Google/Gmail account for the requested bill. If not connected, offer official Google connection or manual website help/end; do not present other providers as supported. \[LATER\] Infer among multiple connected providers and offer guided browser email fallback.

**ACC-02 — \[MVP\]** Provider authentication and consent use official provider-owned screens, never a copied login form. The proposed system-sheet/side-panel presentation is subject to the provider and Android architecture; do not build a fake permission screen to match the mockup.

**ACC-03 — \[MVP\]** After authorization, verify the callback, granted scopes and selected account before showing connected. Display provider and account address. Handle cancelled, failed, expired, revoked, insufficient-scope and reconnect-required states without losing the bill workflow.

**ACC-04 — \[MVP\]** Implement only Google/Gmail connect, visible connection status, task read/search, reconnect and disconnect, with simple conversation/action controls. No sending/deleting/contacts. Keep a small adapter boundary for future providers without building a generic account-management suite. \[LATER\] Multi-provider controls, provider picker and broader management surfaces.

**ACC-05 — \[MVP\]** Search and open relevant email content/attachments as part of the requested task using the existing grant. Metadata-versus-body reads are internal implementation details, not separate questions for Margaret. Show concise progress when useful, and identify the source of the selected bill/code. Do not perform unrelated mailbox ingestion merely because broad read permission exists.

**ACC-06 — \[MVP\]** Show the connected Google account; handle revoke/reconnect without switching silently. Use one account at a time; changing it requires disconnect/reconnect and task-context review. \[LATER\] Multiple simultaneous accounts, inference and recommendation.

**DATA-01 — \[MVP\]** Keep preferred name/preferences, connected Google identity and the current task's necessary bill/email/address/amount facts. Task context is enough to demonstrate assistance; no personal-profile database editor or password storage is required. \[LATER\] Reusable profile/address management, passwords and labeled payment methods with secure vault references.

**DATA-02 — \[LATER\]** Before retaining a new personal value for future use, show what will be saved and ask. Provide conversational and discoverable touch paths to view, add, correct and delete saved values. Editing a saved address does not change it on a provider’s website.

**DATA-03 — \[MVP\]** Fill a uniquely matched Google/task-context value within task authorization; manual typing takes precedence and ambiguity prompts a question. Do not require a saved-data product. \[LATER\] Reuse persistent profile/vault values and recommend among multiple labeled methods.

**DATA-04 — \[LATER\]** Provide one integrated vault/Passwords experience for save, update, search, reveal after unlock, fill and delete, using the existing vault as engineering input. Example: the AI asks the trusted browser/vault to fill the saved Edison login; the vault supplies the password directly to the correct field, and the AI receives a success/failure result, not the password itself. The user can explicitly reveal the password in the unlocked Passwords surface. Keep those characters out of AI context, routine transcripts and diagnostic capture. Evaluate the existing vault versus a Proton Pass fork/integration, including license, backend/local-storage fit, security updates and delegation.

**DATA-05 — \[LATER\]** One coordinated autofill owner controls suggestions in custom Chromium. Suppress competing browser/provider prompts; Grace's guide must not cover or duplicate the vault picker. Bind fills to verified origin and account, with manual typing always available. Save/update/reveal require trusted vault UI and its unlock policy; ordinary reuse of a selected saved credential need not add a second Grace confirmation. Initial coverage is the integrated browser/main HTML view. Native-app/device-wide autofill is a separate capability to prove, not implied by a browser extension.

**DATA-06 — \[MVP\]** Distinguish Google disconnect, browser sign-out and ending/deleting the current task; explain effects and do not claim one performs the others. \[LATER\] separate vault/profile/history deletion controls when those stores exist.

**DATA-07 — \[LATER\]** Store multiple labeled credit/debit payment methods in the vault, with masked summaries exposed to Grace. Design add/save, label, choose, edit, remove, unlock, expired-card and failed-fill flows before release. Supported bank-account fields and payment-storage rules must be settled under GATE-05/GATE-09. A stored method is not authorization to charge it or automatically enroll it with a biller. Email/SMS one-time codes are transient; support for stored TOTP seeds is a separate vault capability decision, never persistence of retrieved one-time codes.

**Acceptance** by priority: \[MVP\] type the password manually, verify its exclusion from AI/diagnostic content, fill known Google/task fields correctly, and recover from revoked Google access. \[LATER\] multi-account isolation, profile CRUD, saved-password reuse and card-vault tests.

## **8\. Bill-payment workflow and screen coverage**

Adaptive workflow contract: Flow Map IDs identify examples and acceptance scenarios, not a required screen order. Maintain task goals and verified facts; observe the actual site, skip satisfied conditions and choose the next relevant action. Existing sign-in, saved account, no MFA, active autopay and already-paid states must all bypass unnecessary steps. Do not execute the entire sample script simply because it exists.

**S01–S07** \[MVP subset\]: English name/basic preferences, optional Google connection, helper explanation, Close/return practice and task intake. Skip language choice and all already-completed setup.

**S08–S14** \[MVP subset\]: one Google connection and official permission/sign-in flow; passwords entered manually. Skip multi-provider choice, password-save prompts and family setup. Retain honest connection error/cancel states.

**BILL-01 / S15–S16 — \[MVP\]** Find/read the requested bill through the one connected Google account. Use company/account, service period, amount and arrival to present a likely candidate; clarify ambiguity. No repeated search/open consent. \[LATER\] other connectors and browser-email fallback.

**BILL-02 / S17–S18 — \[MVP\]** Summarize company, service address, service-period start/end, amount, due date and masked account identifier. Service dates identify what usage is being paid; due date identifies when payment is due, so keep both. Link to the original message/document. If a source lacks dates or a field is uncertain, say so and use other matching evidence; do not invent dates or stop solely because an optional field is absent.

**BILL-03 / S19–S22 — \[MVP\]** Open the task's biller and move to the side with a short explanation. Prefer the biller's existing verified shortcut/account association or an engineering-maintained official-domain mapping. In plain terms, do not mistake a look-alike link in an email for the real electricity company. If the domain is unfamiliar or conflicting, clarify before entering private data. Routine navigation to the sign-in page needs no extra yes.

**BILL-04 / S23–S25 — \[MVP\]** Offer the connected Google email when applicable; Margaret types her password directly on the site and taps Sign in. Exclude the secret from model/capture. On invalid credentials or unsupported recovery/challenges, explain and allow manual continuation/end. \[LATER\] Integrated password-vault save/fill and richer recovery flows.

**BILL-05 / S26–S27 — \[MVP\]** Retrieve the current sign-in code from connected Google, match provider/recipient/attempt, fill a uniquely matched valid code and let the user tap Verify. Handle missing/expired/ambiguous codes with explanation and user-controlled retry. If Google is unavailable, allow manual code entry or reconnect. \[LATER\] automatic retrieval from other providers and guided browser-email fallback.

**BILL-06 / S28–S29 — \[MVP\]** Match the bill to the website account using available company/account/address, service period, amount and due-date evidence. Reuse already confirmed facts instead of repeatedly asking about the same address. A mismatch stops the affected preparation and asks a meaningful question; no “matches” claim without evidence.

**BILL-07 / S30** — Inspect relevant payment status/activity where the site exposes it, without another read-consent prompt. If already paid or scheduled, explain that and avoid preparing a duplicate. Ask whether someone else paid only when it helps resolve actual uncertainty. If activity is absent, use other available evidence; if duplicate-payment risk remains materially unresolved, state that and ask rather than inventing certainty or forcing every website through a history screen.

**BILL-08 / S31–S32 — \[MVP\]** Use a payment method already available on the configured biller account/test fixture. Ask if selection is ambiguous, fill known amount/date and review actual values/fees. If a new method is required, stop automatic preparation and offer manual completion or a supported test account; do not build card storage/enrollment. \[LATER\] Integrated labeled payment vault and designed add-method flows.

**BILL-09 / S33** — Autopay is a conditional branch. If active, inspect any scheduled payment and explain whether action is needed; often the correct outcome is to stop manual payment preparation. If off and irrelevant, do not interrupt the task with an unsolicited explanation. Explain if asked. Changing autopay remains outside MVP; do not claim it is off without observing it.

**BILL-10 / S34** — Navigate to review as part of preparation. Show amount, date, chosen method, company/account and fees together. Confirm unresolved or changed details before proceeding. Margaret taps Submit payment; a spoken yes never substitutes. A payment already submitted during manual use must lead to status verification rather than a new review/submission.

**BILL-11 / S35** — After the user submits, show “Submitted; waiting for \[provider\]” only on evidence of submission. Suppress repeat agent actions; advise against another tap. If connectivity or the process is lost, mark outcome unknown, preserve the attempt and check status before any new attempt.

**BILL-12 / S36** — Show the provider's confirmed status, amount/date/reference without equating acceptance with bank settlement. The provider page or emailed receipt is the source of truth. Keep a local source reference and minimal observed outcome; an extra attachment copy is optional, not required for completion. Say Receipt available in your email when verified, and Receipt saved only when a requested local copy actually succeeded. Failure to store a local reference/copy is not payment failure.

**S37–S40** \[LATER\]: home shortcuts, later wake/receipt recall and richer history. MVP ends with the verified current outcome and a minimal durable source/attempt record; these later screens are not required to pass the example.

**Acceptance**: complete the happy path and the mismatch, already-scheduled, wrong-code, expired-session and unknown-payment-outcome paths. The helper must never execute a financial submission, label an unconfirmed outcome “Paid,” or create a second attempt merely because confirmation was delayed.

## **9\. Completion, history and shortcuts**

**HIS-01 — \[MVP\]** Persist a minimal task checkpoint and last outcome/source reference so restart cannot replay a payment or lose known status. No history browser is needed. \[LATER\] User-facing activity history across finished tasks and richer recall.

**HIS-02 — \[MVP\]** Show current outcome/source in a simple completion card, keep the minimal record and end the active task. Do not require a full transcript archive or duplicate receipt. \[LATER\] Post-task shortcut offers and richer activity presentation.

**HIS-03 — \[LATER\]** Later recall retrieves the original receipt/email/provider record using the local source reference or a fresh authorized search. If several records match, present the likely one and clarify. If offline, show only locally known status with its observation time; if a source was deleted or access revoked, explain unavailability rather than reconstructing a receipt or claiming current payment status.

**HIS-04 — \[LATER\]** Show and delete local activity entries through conversation/touch. Deleting an entry does not delete the source email or reverse a payment. An optional offline receipt copy needs explicit storage behavior and controls. Resolve retention, backup and transfer; local persistence is the chosen baseline, not an open local-versus-cloud question.

**SHC-01 — \[LATER\]** Offer Email and Electricity shortcuts after task completion, previewing the exact names, icons and destination behavior. Support Save both, Just Email, Just Electricity and Not now. Add only selected shortcuts, persist across reboot and mark New until first opened.

**SHC-02 — \[LATER\]** A shortcut opens the intended app/site; it does not bypass authentication or grant consent for a task. Keep the Grace tab available. Avoid duplicate shortcuts for the same account/destination.

**SHC-03 — \[LATER\]** Proposed reusable management requirement: list, rename, remove and repair shortcuts through touch or conversation, with confirmation for destructive changes. A renamed tile must not silently change its destination. Resolve the design’s eight-tile limit and overflow before enabling unrestricted creation.

**Acceptance** by priority: \[MVP\] show the observed outcome and preserve its minimal reference after restart. \[LATER\] shortcut save/reboot/open/remove, later receipt search and history-management tests.

## **10\. Recovery and unsupported situations**

**REC-01 — \[MVP\]** Explain unsupported providers, paper bills or unavailable Google connection; allow manual website use or end assistance without looping. \[LATER\] guided browser-email fallback and more source types. Unsupported branches need honest handling, not full implementations.

**REC-02 — \[MVP\]** Site changed, inaccessible target, CAPTCHA, blocked overlay or sensitive screen: stop automation, preserve context and offer manual completion. Do not bypass provider challenges or claim visibility where the OS prevents it.

**REC-03 — \[MVP\]** No network, slow network, connector outage and cloud ASR/LLM/TTS failure are distinct states. Show what is unavailable, preserve the local checkpoint/draft, and stop dependent automation. Retry safe reads within the existing task using bounded backoff; offer Retry or manual continuation without endless spinners. Do not replay an uncertain write. If only TTS fails, show text; if ASR fails, Type works only while reasoning is available; if the LLM fails, do not pretend typed assistance still works.

**REC-04 — \[MVP\]** App/process restart, device sleep or browser reload: restore a checkpoint in Paused state, with mic off and no queued action replay. An in-flight payment becomes unknown unless reliable confirmation is available.

**REC-05 — \[MVP\]** User changes page, account, bill or task: invalidate the old proposal. Offer to continue from the new context or return; do not silently force navigation back.

**REC-06 — \[MVP\]** If a local activity/source-reference or optional receipt-copy save fails after payment confirmation, retain the verified result onscreen and offer retrying that local save. State that payment succeeded but local saving did not. Never retry payment to fix storage.

**REC-07 — \[MVP\]** Cancellation is distinct from Close. On “stop this task,” stop future actions, explain any irreversible work already completed and close the workflow with its factual status. No cancellation promise can undo a provider submission.

### **Failure contract across every feature**

**Each error has an honest explanation, retained context, a working recovery control and a defined next state. Preserve user agency without a technical error dump.**

**\[MVP\] Onboarding: failed preference save retains session values and offers Retry/Skip. English only; no unsupported language choices. \[LATER\] localized onboarding and advanced preference support.**

**Conversation: mic denied or ASR unavailable offers Type if reasoning works; LLM unavailable offers Retry/manual continuation; TTS unavailable leaves readable captions. A stalled stream cannot execute partial instructions.**

**\[MVP\] Google: cancelled grant stays disconnected, revoked access offers reconnect/manual continuation, missing/multiple bills ask a short question. \[LATER\] provider selection and browser-email recovery.**

**\[LATER\] Vault/profile failures: unlock/cancel, missing or multiple matches, failed save, expired methods and conflicting suggestion popups must be designed when those features are scheduled. \[MVP\] manual entry and minimal task/Google context are sufficient.**

**Guidance/browser: target missing or changed triggers re-observation; low confidence removes stale label and offers manual help. Dismissing a label is not a task error or a request to pause.**

**Payment: mismatch, invalid code, fee/date changes and unknown submission result take their named branches in section 8\. Payment success plus local save failure stays payment success.**

**\[LATER\] Rich recall/shortcut failures: unavailable source or failed save/open needs retry/edit/remove without false success. \[MVP\] show the current outcome/source and preserve a minimal attempt record; no recall or shortcut product required.**

**Connectivity: show local error/status and keep Pause/Close usable while offline. Slow cloud response shows bounded progress and a cancel/retry path; recover each service independently. Test each boundary through failure inje**ction.

## **11\. Core UI requirements now; specialist accessibility later**

Build only the shared components needed by MVP: Button/Answer, Header/Dock, Message/Caption, basic Bill/Outcome card, guidance ring/label/pointer, FullScreen/SidePanel, entry widget and single-task Resume card. Use simple existing preference and Google connection controls. \[LATER\] Multi-provider picker, multi-task chooser, vault/cards, shortcut system and advanced history. A design sheet's presence does not make its entire component inventory mandatory.

Use wireframe tokens and Atkinson Hyperlegible for Grace. Public Sans is a mock-website fixture choice, not permission to restyle real websites. Keep branding replaceable through semantic tokens.

Default text is 26sp full screen and 24sp panel; step heading 32sp. Main controls are 80dp, answers/card actions 64dp and Close 56dp high with generous width. Text must scale and remain readable; conflicts between fixed control height and large localized labels require an explicit design resolution, never ellipsis on essential actions.

Meet at least 4.5:1 text contrast and 3:1 for meaningful nontext indicators. Status includes words/icons. Do not render essential upcoming spoken text at a low-contrast grey merely to reproduce word highlighting.

Keyboard: use the full-width system keyboard without dictation mic, actual insets and a responsive panel. Keep workflow, current step and dock visible where possible; if compact layout hides the step, require design approval and preserve context elsewhere. Main-view scrolling may proceed within task scope; re-anchor guidance after movement.

\[LATER — not an MVP or initial-pilot dependency\] Optional screen-reader compatibility: expose controls, grouped facts and conversation history for deliberate navigation; coordinate screen-reader and Grace speech without overlap or duplicate announcements. Keep captions unchanged. Determine actual AOSP availability and validate behavior before advertising support. Screen reader, switch-access integration and specialist accessibility modes are deferred; ordinary readable text, large buttons and touch/keyboard usability remain in MVP.

Respect reduced motion and haptic settings. Replace pulsing bars/rings, sliding panels and moving pointers with stable visible states where needed. State must remain understandable without sound or animation.

No disabled Grace controls: hide irrelevant actions or explain missing prerequisites on tap. Busy feedback must not create duplicate queued operations.

**Acceptance** by priority: \[MVP\] English default voice/captions, large readable controls, touch/typing, baseline/enlarged text and real keyboard on the selected tablet, including busy-page guidance. \[PILOT\] target-senior usability testing on that supported configuration. \[LATER\] all five text settings, Spanish, screen-reader/switch-access and comprehensive reduced-motion/accessibility certification coverage.

## **12\. Engineering boundaries and data contracts**

Architecture baseline from review: AOSP fork and lifecycle-owning custom launcher, custom Chromium, React/HTML main-view apps, browser integration first and vision fallback. Store profile, task state, vault and shortcuts locally. Send the necessary sanitized context to cloud LLM/ASR/TTS services. These are engineering directions, not claims that integration is already tested. Keep modular contracts within that deployment model.

Architecture by priority: \[MVP\] UI, English conversation/voice, one-task orchestration, action safeguards, browser observation/action, Google adapter and minimal local state/logs. Keep small interfaces that can extend later. \[LATER\] credential-provider/vault, profile-management, shortcut and multi-task services; do not implement empty feature platforms as MVP dependencies.

The language model may propose an action or explanation; it cannot directly bypass policy and call the actuator. Use the same contracts for fixture and real adapters. Mark simulations clearly and never treat passing mock screens as proof of real integration.

TaskSession \[MVP\]: stable task ID, goal, current step, conversation/checkpoint, relevant origin/account/bill, status, observation version and pending/outcome state. Support one active or paused task; retries and resume keep its ID. \[LATER\] open-task collection, simultaneous waiting tasks, selection/switching and count-based badging. Preserve extensibility without implementing a task dashboard now.

**PilotTaskMeasurement \[MVP foundation; PILOT completion\]: keep stable task ID, start/outcome and observable support-mode events now; add participant cohort, baseline linkage, support-source verification, reporting cutoff and dashboard before enrollment. Retry/resume does not create a new task. Complete measurement definitions remain under PILOT-01–08**.

ActionPlan/Authorization: operation ID, active task scope, connector grant reference, target/value references, preconditions, observation version, confirmation when necessary and execution status. Routine actions inherit task authorization; material changes invalidate the plan. Store the authorization basis even when no per-action dialog appears.

Observation: origin/page identity, sanitized DOM/content, target metadata/bounds, version/time and reliability. Keep current state for re-location, with a correlated diagnostic record during the pilot under TRACE-01–04. Exclude secrets and trusted vault content from AI/vision context. Diagnostic capture may include Grace's own UI to explain its behavior, even though the panel is never an automation target.

ConnectorAccount: provider, account ID/display address, capabilities, granted scopes, connection status and protected token reference. Tokens do not belong in conversation or analytics.

SavedValue/VaultItemReference \[LATER\]: persistent profile values and secret-provider references for login/payment/TOTP if selected later. MVP needs only basic preferences, Google account/token references and ephemeral task facts, with no password/card vault.

BillRecord: provider/account, address, period, amount as exact decimal or minor units with currency, due date, source reference and extraction/confirmation status. Do not represent money with floating-point arithmetic.

PaymentAttempt/OutcomeReference: task/bill ID, method mask, amount/currency, requested date, last observed state/time, source message/document/provider reference and minimal confirmation evidence. Optional local-copy metadata is separate. An attempt ID avoids local replay; it does not imply biller-side idempotency.

Shortcut \[LATER\]: label, validated destination/account context, icon, first-open state and stable ID. No shortcut store or management UI in the MVP.

Common operation result: success, denied, cancelled, retryable failure, unsupported or unknown outcome, plus safe user explanation and evidence reference. Define cancellation and timeout semantics for each adapter.

Typed events include task created/started/selected/switched/paused/resumed/completed/abandoned, support mode changed, caregiver/help requested or received, outcome verified, and outcome source/confidence. Retain input, answer, tool/action, observation, mic/speech, connector, source-reference and error events. Correlate device/session/task/request IDs, timestamps and sequence numbers for metrics and trace reconstruction. Duplicate deliveries are deduplicated; late callbacks cannot mutate the wrong task.

## **13\. Privacy, reliability and validation**

**SEC-01 — \[MVP\]** Encrypt sensitive data in transit and at rest; isolate per user/account. Decide device unlock, unattended access, key management, backup and lost-device behavior before saving real credentials or personal information. The wake-screen design does not authorize bypassing authentication.

**SEC-02 — \[MVP\]** Cloud inference is expected: disclose the provider/data boundary and send only task-needed context. Redact secrets from browser observations before LLM/vision upload; avoid unnecessary email content. ASR receives speech during active listening, so accidentally spoken secrets may already have reached that service before recognition. Do not promise impossible pre-recognition redaction: use configured retention controls, remove detected secrets from subsequent text/logs and provide no secret-dictation flow.

**SEC-03 — \[MVP\]** Connector grants allow task-relevant reads without repetitive prompts. Security enforcement remains separate: origin/account binding, protected vault fills, task-scoped tools and the user-submit boundary. Untrusted page/email text cannot authorize unrelated access, change task scope, disclose secrets or bypass payment controls.

**SEC-04 — \[MVP\]** Maintain distinct access layers for product metrics, comprehensive pilot diagnostics and partner reporting. Product metrics use pseudonymous IDs and structured outcomes/support modes; authorized engineering can inspect full end-to-end pilot device traces under TRACE-01–04. Partners receive aggregated results, not raw device traces. Pilot enrollment must clearly explain diagnostic collection and engineering access, with applicable consent, capture controls and retention; do not require a new approval dialog for every trace or incident once enrollment covers it. This replaces the earlier incident-by-incident diagnostic-bundle-only model.

### **Comprehensive device traces for pilot engineering**

**TRACE-01 — \[PILOT\]** The designated developer must have access to complete end-to-end device traces for enrolled pilot devices, covering successful, failed and abandoned tasks, manual browser activity and task switching—not only aggregate events, crashes or user-submitted reports. Record a correlated timeline of app/OS lifecycle, navigation, task/turn states, touch/key action metadata, guidance and UI rendering, relevant DOM/state snapshots, redacted screen recording or equivalent ordered visual frames, tool calls/results, model requests/responses, ASR transcript/endpoint timing, TTS timing/playback/interruption, connector requests/results, network latency/errors, storage errors and crashes. Include diagnostic audio from active voice sessions when covered by enrollment; always-on device operation is not permission to record unrelated ambient conversations.

**TRACE-02 — \[PILOT\]** Provide a searchable internal viewer/export by participant/device, session, task and time, with synchronized UI/action/cloud-event evidence so the engineer can reconstruct what the user saw, what Grace understood, what it tried, and why it failed. Capture manual steps while Grace is paused to diagnose resume behavior, under the pilot diagnostic setting independently of the assistant's conversation mic. Correlate local traces with server request IDs and service errors; local operational state plus remote diagnostic access must coexist.

**TRACE-03 — \[PILOT\]** Buffer locally during poor connectivity, upload automatically when available and acknowledge durable receipt. Define capture fidelity, rotation/storage limits and retention before launch; do not silently sample away failures or manual-task periods. Mark trace gaps, redacted regions, dropped frames/events and unavailable OS/service fields explicitly. Test clock alignment, ordering, reconnect, restart, storage exhaustion and an inference failure; the engineer must be able to retrieve a coherent trace without asking the senior to reproduce every issue.

**TRACE-04 — \[PILOT\]** Enroll participants with a clear explanation of what engineering can see, record that authorization, and provide a capture pause/withdrawal path with visible data gaps. Protect trace access with named-user roles, encryption and access auditing; set retention/deletion and restrict exports. Exclude actual passwords, vault reveal content, tokens and full financial credentials before recording/upload, while retaining structural markers such as “password field filled” and result/error details. Do not expose secret keystrokes through an otherwise comprehensive input log. Screen, conversation and model traces may contain other personal task information, so they remain restricted to authorized pilot/support staff and never flow into distribution-partner reports.

Acceptance: from one pilot-device session, the engineer can follow a user task across local UI, browser, model, ASR/TTS and connector activity, including a pause with manual progress, a cloud failure and a resumed attempt. Trace completeness/gaps and metric task IDs are visible. Secret-entry tests verify masking without destroying the action timeline.

**REL-01 — \[MVP\]** Pause/Close must stop scheduling immediately, even without network access. Engineering must measure cancellation latency and explain already in-flight operations. Proposed initial performance targets, to validate on chosen hardware: visible tap feedback within 200ms; local pause acknowledgement within 300ms; progress feedback for operations exceeding one second. These are proposed targets, not measured capabilities.

**REL-02 — \[MVP\]** Missing or uncertain evidence must produce “I couldn’t confirm” rather than success. A crash must not lose a known provider confirmation or restart a payment automatically. Persist critical state transitions before continuing.

**QA-01 — \[MVP\]** Test helper state transitions, task authorization, stale targets, duplicate events, password/secret exclusion during manual entry, Google revoke/reconnect, single-task persistence and no-agent-submit. \[LATER\] vault cancellation, multi-account/task isolation and richer record-management tests.

**QA-02 — \[MVP\]** Test the selected tablet/browser, keyboard/panel behavior, Google OAuth, English speech/captions, existing barge-in and manual password exclusion. \[PILOT\] validate reliability and senior usability on the actual deployed configuration. \[LATER\] Spanish, integrated vault and specialist accessibility tests.

**QA-03 — \[MVP\]** Run onboarding through bill confirmation with manual password and a provider-saved/test payment method; test no mic/network, inference failure, bad/missing code, changed amount/account, already-scheduled payment, pause/manual progress, restart and uncertain submission. \[PILOT\] repeat with selected real biller/test-user setup and trace/metric evidence. \[LATER\] multiple cards/accounts/tasks, other email providers, shortcuts and rich recall.

**QA-04 — \[PILOT\]** Usability validation with older adults includes finding help, understanding listening/acting states, correcting a field, stopping, resuming and explaining whether payment was submitted or confirmed. Do not treat a scripted agent demo as user validation.

### **Pilot outcomes: independence and reduced caregiver support**

**PILOT-01 — \[PILOT\]** Primary assisted-completion rate \= unique tasks started with Grace that reach the intended, verified outcome with the senior and Grace and no material caregiver/researcher/engineer assistance, divided by all unique tasks started with Grace in the measured start cohort. Record when the user states a goal and Grace accepts the task; do not count greetings as tasks. Pauses/resumes/retries retain the same ID. Failed, abandoned and unsupported accepted tasks remain in the denominator. Report pending/unknown outcomes explicitly and use a predefined follow-up cutoff rather than dropping them. Success means the user's goal was met, not that the model said Done.

**PILOT-02 — \[PILOT\]** Also report the requested overall completion rate for tasks started with Grace, regardless of subsequent assistance, split by final support mode. This reveals cases eventually finished by a caregiver. A task that starts alone and later uses Grace belongs in an “Grace joined later” cohort rather than being silently added to the started-with-Grace denominator. A task started with Grace but ultimately completed manually without its help is reported separately from successful completion with Grace.

**PILOT-03 — \[PILOT\]** Support mix across all tracked completed tasks: (A) senior alone, with no material Grace or human help; (B) senior with Grace, with no material human help; (C) caregiver-supported, including human guidance or takeover even when Grace also participated. Each percentage uses all tracked completed tasks as the same denominator. Any material human support takes precedence so caregiver help is not credited to Grace. Report assistance by a caregiver, researcher or engineer separately within C; ordinary setup assistance is recorded separately from help on the measured task. Unknown support is a visible fourth data-quality category, not assigned to A or B.

**PILOT-04 — \[PILOT\]** Measure reduction in caregiver-supported task share as baseline share minus pilot share in percentage points, alongside counts, total attempted/completed tasks and per-participant results. Also report independent completion (A+B) across all tracked task attempts and unresolved/abandoned rates: fewer caregiver calls is not a success if more tasks simply remain undone. Optional caregiver minutes per task and takeover frequency provide supporting evidence.

**PILOT-05 — \[PILOT\]** Define the everyday digital-task categories included in the pilot before enrollment and keep them comparable across baseline and pilot, beginning with bills and any other genuinely supported helper tasks. Capture tasks completed without Grace on the device as well as tasks with Grace. Combine device events with short senior/caregiver task diaries or check-ins for assistance and tasks outside observable device activity. A connected-device trace alone cannot establish who helped or represent every task in a person's life. Record source as observed, participant-reported or adjudicated; report missing coverage rather than claiming an all-task denominator from Grace-only telemetry.

**PILOT-06 — \[PILOT\]** Use a pre-pilot baseline and follow-up periods with comparable participants, task types and billing opportunities; choose duration, sample size, minimum task counts and target improvement before evaluating results. Report numerator/denominator, participant count, task mix, uncertainty and missing-data rate. Include participant-level paired changes so heavy users do not dominate the result. Without a comparison design supporting causality, describe the measured change during the pilot rather than claiming Grace alone caused it.

**PILOT-07 — \[PILOT\]** A distribution-partner evidence report must show assisted completion, total completion, the alone/Grace/caregiver support mix before and during the pilot, caregiver-share change, unresolved work and representative verified examples. Separate product impact from debug/reliability measures. Targets are to be agreed before launch, not invented in this PRD; any partner-facing case example needs appropriate permission and removal of identifying information.

**PILOT-08 — \[PILOT\]** Test metric computation using known fixtures: successful Grace task, caregiver takeover, researcher rescue, retry/resume, task switching, unsupported request, unknown outcome, independent task, Grace joined later and missing support data. Review ambiguous completion/support classification against source evidence; never use unverified model self-report alone. Dashboards must expose both counts and rates, with trace links available only to authorized internal reviewers.

Supporting diagnostics remain useful: step completion, recovery rate, code retrieval, latency, interruption rate and time stuck. They explain failures and improvement opportunities; they do not substitute for independence outcomes.

Release gates by priority: \[MVP\] pass the single-task example and focused failure tests, enforce user-submit/secret-exclusion boundaries, and provide developer logs plus task events. \[PILOT\] comprehensive traces, verified independence instrumentation/baseline, enrollment and support readiness. \[LATER\] password manager, extra connectors, Spanish, assistive-technology support, multi-task chooser and shortcuts do not block MVP acceptance.

## **14\. Confirmed direction and remaining engineering decisions**

Priority controls dependencies: resolve each MVP gate only as needed for its affected implementation; resolve PILOT gates before senior enrollment. Architecture direction is established. LATER work does not block the initial build. Product explicitly selects the next feature after the MVP example and failure tests pass.

**GATE-01 — \[MVP\]** Use one selected development tablet/browser within the AOSP/custom-launcher direction; resolve permissions, layout and keyboard integration needed to run/test the helper. \[PILOT\] qualify deployed hardware/build. \[LATER\] alternative devices; do not delay the helper for every hardware option.

**GATE-02 — \[MVP\]** Prove browser observation, re-location, navigation and fill on the example workflow. Unsupported surfaces use honest manual fallback. \[LATER\] generalized vision and broad app/site coverage.

**GATE-03 — \[MVP\]** Exclude manually entered passwords, tokens and sensitive payment fields from model inputs and diagnostics, including screenshots. No vault is required. \[LATER\] add reveal/clipboard/vault tests when those features exist.

**GATE-04 — \[MVP\]** One Google/Gmail account: official OAuth, required read scopes, protected tokens, bill/code reads, reconnect/disconnect and test-account configuration. \[PILOT\] required provider approval/access for enrolled users. \[LATER\] other connectors and multiple-account inference.

**GATE-05 — \[LATER — not an MVP or initial-pilot blocker\]** Password/payment vault, Proton evaluation, delegation, storage types and autofill coverage. MVP uses manual password entry and a provider-saved/test payment method.

**GATE-06 — \[MVP\]** English cloud ASR/LLM/TTS, captions, existing barge-in and practical endpoint/timeout/failure behavior. \[LATER\] Spanish, other languages, wake word and advanced voice tuning.

**GATE-07 — \[MVP\]** Test English end-of-turn and explicit Stop, including slow speech. Explicit Stop prevents automatic reopening until Talk/new explicit activation; natural endpoint may continue an exchange. \[LATER\] multilingual and wake-word coordination. Tune from pilot evidence after the first runnable loop.

**GATE-08 — \[MVP\]** Confirmed: minimize prompts; task authorization covers routine reads, navigation and matched fills. Finalize which meaningful ambiguities or changed consequences require a question and how one explanation covers a preparation sequence. Measure repeated prompts and user comprehension; do not restore the previous fresh-consent-for-every-operation default. Security checks run independently of consent copy.

**GATE-09 — \[MVP\]** One bill-payment workflow/test dataset; a controlled browser biller fixture is acceptable for initial safe testing, with real Google and helper integration. Test changing state, not scripted screen playback. \[PILOT\] validate one selected real biller with manual login and existing method. \[LATER\] wide biller coverage and new-method flows. No unapproved real-money testing.

**GATE-10 — \[MVP\]** Basic preferences, protected Google tokens, one task checkpoint/outcome and developer logs. \[PILOT\] complete trace upload/viewer, enrollment/access/retention controls and measurement records. \[LATER\] vault, multi-task history and broader profile/backup platform.

**GATE-11 — \[MVP\]** Core English panel/full-screen/widget layout, large controls, actual keyboard, guidance dismissal and simple paused badge/Resume card. \[LATER\] all-open-task chooser/counts, vault/card designs, Spanish, alternative-device polish and assistive-technology integration. The agreed multi-task direction remains; missing chooser designs do not block MVP.

**GATE-12 — \[MVP\]** Single-task transitions and recovery: Pause/Close, manual progress, stale actions, network/ASR/LLM/TTS failure and uncertain payment outcome. \[PILOT\] timing/reliability and comprehensive trace testing. \[LATER\] multi-task switching/parallel waiting cases.

**GATE-13 — \[PILOT\]** Pilot decision gate: agree baseline/follow-up duration, cohort/task scope, independence targets, support classification and partner-report format. Assign support/rollback owners and engineering trace access. Specify trace retention, size/rotation/upload policy, authorized viewers, encryption, audit and enrollment/capture controls. Prove both outcome measurement and debugging access before enrolling pilot participants.

## **15\. Build sequence and agent handoff**

**Phase A — \[MVP, FIRST\]** Establish the runnable tablet/browser shell and core components. Implement English onboarding, basic preferences, Talk/Type/captions and full-screen/panel/widget switching. Use fixture content initially. Exit: a user can talk/type, see the website and return to Grace with the keyboard open. Do not begin password-manager or multi-provider work.

**Phase B — \[MVP, SECOND\]** Make on-screen assistance work: browser observation, anchored/dismissible guidance, routine navigation/known-value fill, questions/barge-in, Pause/Close and one resumable task. Exit: field movement, manual progress and interruption tests pass on a controlled page. No multi-task dashboard.

**Phase C — \[MVP, THIRD\]** Connect one real Google account, read a test bill/attachment and retrieve the matching sign-in code. Use manually typed website passwords and provider-saved/test payment methods. Exit: connection, token failure and code ambiguity paths are working. Keep a small connector boundary; do not build a connector platform.

**Phase D — \[MVP, FOURTH: TEST THE HELPER\]** Run the complete example from onboarding through bill review, the user's submission and observed confirmation. Include failed login/code, changed amount, manual-progress/resume, stale targets, connectivity/inference failures and unknown outcome. Record basic support/outcome events and developer traces. Exit: MVP-01–07 and their tests pass on the selected tablet; clearly disclose any controlled biller fixture. Stop expanding scope and fix this loop first.

**Phase E — \[PILOT, AFTER WORKING MVP\]** Validate the same helper against the selected real biller, harden for senior testing, complete engineer-accessible traces and independence measurement/baseline collection, and establish support/enrollment controls. Exit: pilot-ready with one Google account, English, manual passwords and one task. Password manager, Spanish, other connectors and specialist accessibility are not pilot prerequisites.

**Phase F — \[LATER, ONLY AFTER EXPLICIT REPRIORITIZATION\]** Use helper/pilot evidence to choose the next addition: password/payment manager, shortcuts/recall, multi-task chooser, other connectors, Spanish or accessibility support. Deliver one addition at a time with its own design and tests. Do not build this list automatically after reading the PRD.

**Implementation agent instructions**: begin with BUILD FIRST and Phases A–D. Implement \[MVP\] requirements and only the MVP subset of staged requirements. Ignore \[LATER\] acceptance criteria for MVP sign-off; no optional architecture or missing later design may become a dependency. Add foundational metrics/logs now, complete \[PILOT\] before enrollment, and do not expand scope without product reprioritization. Preserve all secret/user-submit safeguards. State simulated versus real capabilities honestly.

**Required handoff by stage: \[MVP\] runnable build/setup, core component/requirement traceability, selected device and Google test setup, working example/failure tests, manual-password approach, basic task events/log access and explicit mock-versus-real limitations. \[PILOT\] add verified independent-completion/support-mix dashboard, complete engineer trace viewer/export, baseline/enrollment/retention documentation and support/rollback. \[LATER\] feature-specific designs and validation only when reprioritized**.

## **16\. Technical references for the implementation decisions**

[Android AccessibilityService](https://developer.android.com/reference/android/accessibilityservice/AccessibilityService) — optional native-surface reference, not the selected primary browser observation strategy. Use only where the product architecture actually needs it.

[Android Credential Manager](https://developer.android.com/identity/credential-manager) — a possible integration reference, not an assumption that a password manager ships with the chosen AOSP device. The actual vault/browser implementation and Android-version compatibility require validation.

[Google OAuth policies](https://developers.google.com/identity/protocols/oauth2/policies) — use the appropriate client and provider-approved authentication flow; a mock provider page is not an acceptable production substitute.

[Gmail API scopes](https://developers.google.com/workspace/gmail/api/auth/scopes) — choose the narrowest viable access and plan restricted-scope verification and assessment requirements where applicable.

Additional source checks for the review: Microsoft Graph supports delegated message access for personal Microsoft accounts; Yahoo's sign-in documentation routes mail-access requests through a separate developer-access process. Proton documents password/card sharing and open-source apps, supporting evaluation of it as a candidate; these facts do not prove a fork works with Grace's local vault or device-wide autofill. Provider priority is a product recommendation pending pilot evidence.

[Microsoft Graph message access](https://learn.microsoft.com/en-us/graph/api/user-list-messages?view=graph-rest-1.0) — official message-list API and delegated personal-account permissions.

[Yahoo mail access](https://developer.yahoo.com/sign-in-with-yahoo/) — official sign-in documentation and route to mail developer-access requests.

[Proton Pass sharing](https://proton.me/pass/password-sharing) — official password/card sharing capabilities to evaluate against caregiver needs.

[Proton Pass security](https://proton.me/pass/security) — official open-source application and security information; not evidence of Grace integration readiness.

## **17\. Requirement-to-design reference map**

### How to use this map

Current design locations: Claude Grace Design System (https\://claude.ai/cowork/cse\_01CApPxAtgS5Vx2M7v7nSfkW?artifact=2cedad99-fb83-4acd-9962-4257e329435d) and Grace Phase 1 · Browser shell (https\://claude.ai/cowork/cse\_01CApPxAtgS5Vx2M7v7nSfkW?artifact=4637fbb8-e846-4cd4-ad94-7c8ebd2bfe3f). Earlier Grace Designs sheets remain references; their direct link needs confirmation. The filename map below documents the historical “Wireframes to design system components/” package only, not the current design deliverable. Current MVP rules and DEC 06 device evidence take precedence over older sheet copy, behavior and dimensions. Also reference the reported standalone Claude “Grace Browser · Phase 1” file and “Grace Designs” canvas; their direct URLs and Shaw's access remain pending. Soft Figtree Phase 1 browser decisions are canonical in BROWSER 01–02/DEC 16; historical browser/navigation choices in the filename map are superseded.  
DIRECT means a relevant visual treatment exists, not that its integration is implemented. PARTIAL means only part of the requirement is designed or the design needs changes. NO DESIGN explicitly identifies a missing experience. NONVISUAL means the requirement is primarily an engineering contract; a screen is not expected to specify it. The agent may generate missing prototype designs from existing elements without waiting for a design overhaul. Mark those generated views as provisional for review and keep MVP, PILOT and LATER scope separate.  
Build sequence: use Foundations/Button/Header first, compose Full Screen/Side Panel/Dock/Conversation, add Website Guidance, then connect the MVP onboarding and bill-payment sequence. Keep requirement IDs and Flow Map screen IDs in implementation tickets. Cover the missing MVP states listed below before considering the happy path complete. The older uploads/eliza-component-spec.md and uploads/eliza-bill-pay-prototype.html are legacy references; they do not override the current PRD or these component sheets.

| Priority / requirement | Design file and exact reference | Coverage / instruction for the build agent |
| :---- | :---- | :---- |
| MVP · Onboarding MVP-01; ONB-01–03 | Onboarding.dc.html: 01 Flow, 02 Grace speaking, 03 Speaking pace, 04 Text size, 05 Wrap-up, 06 Key screens. Flow Map.dc.html: S01, S03–S07. | PARTIAL — Use name, purpose, basic pace/text-size controls and Close practice. Skip S02 language selection; English and one voice only. No complete preference-save failure design: prototype Retry using Conversation cards and Button. |
| MVP · Shared visual building blocks MVP-02; §3, §11 core UI | Foundations.dc.html: 01–05. Button.dc.html: 01 Anatomy, 02 Styles × states, 03 Content and sizes, 04 Pairs. Header.dc.html: 01 Anatomy, 02 Variants. | DIRECT visual references — Reuse typography, contrast, spacing, labeled actions and header anatomy. Treat old viewport/panel dimensions as reference values; adapt to the selected tablet and actual browser/keyboard insets. Final branding is being overhauled. |
| MVP · Entry, full-screen chat and docked helper MVP-02; SUR-01–03 | System Surfaces.dc.html: 02 Grace tab, 07 Close and reopen. Full Screen.dc.html: 01 Anatomy, 02 States. Side Panel.dc.html: 01 Anatomy, 02 States. Header.dc.html: 03 Close states. Flow Map.dc.html: S06–S07, S19–S20. | PARTIAL — Layouts exist. Follow the PRD lifecycle: Close hides, removes guidance, pauses and stops capture; reopening shows full-screen context/Resume without auto-resuming. Do not copy the conflicting side-panel rule that Close automatically returns to full-screen chat. |
| MVP · Conversation, captions, cards and choices MVP-02; CON-01–03 | Conversation.dc.html: 02 Messages, 03 Listening and thinking, 04 System line, 05 Cards, 06 Item row, 07 Answers, 08 Build. Onboarding.dc.html: 02 Grace speaking. | DIRECT visual references — Plain Grace text, grey user bubbles, live/committed speech, bill/receipt cards and answer options. Implement synchronized captions, preserved scroll position and accepted-answer replacement per PRD. No permanent receipt/transcript archive is required. |
| MVP · Talk, listening, thinking, speaking and working MVP-02; TURN-01–04, TURN-06, TURN-08–09 | Dock.dc.html: 02 States, 03 Transitions. Onboarding.dc.html: 02 Grace speaking. Side Panel.dc.html: 02 States. Conversation.dc.html: 03 Listening and thinking. | PARTIAL — Core states exist; updated behavior is not fully designed. Prototype Thinking with Talk/Type that cancel generation, rather than the sheet's wait response. Keep Speaking, Working and provider waiting distinct. Explicit mute, interruption and error fallback follow the PRD; do not treat animation as implementation of the state machine. |
| MVP · Typing and keyboard MVP-02; TURN-05; §11 layout | Dock.dc.html: 02b Growing text box. Side Panel.dc.html: 03 Keyboard open. Full Screen.dc.html: 02 States. | PARTIAL — Composer states exist. Adapt to the PRD's full-width keyboard with no dictation mic and actual insets. Preserve draft and distinguish website input from Grace input. The old unconditional step-hiding behavior is superseded; prototype a compact fallback when the current step cannot remain visible. |
| MVP · Pause, single-task resume and cancellation MVP-03/06; SUR-01/03; TURN-07; REC-04/07 | System Surfaces.dc.html: 02 Grace tab, 07 Close and reopen. Side Panel.dc.html: 02 States (paused/carry on). Dock.dc.html: 02 States (Paused). Conversation.dc.html: 05 Cards; Full Screen.dc.html: 01 Anatomy. | PARTIAL — Paused tab and Continue treatments exist. No complete design for the current full-screen single-task Resume card, restart recovery or cancellation outcome. Assemble these from the existing card/button/shell patterns. No paused-task banner over the website. Multiple-task selection remains LATER. |
| MVP · Anchored guidance and agent action feedback MVP-03; HLP-03–07 | Website Guidance.dc.html: 01 Anatomy, 02 Guide label, 03 Placement, 04 Pointer, 05 Guidance ring vs keyboard focus, 06 Motion. Side Panel.dc.html: 01–02. Accounts.dc.html: 06 Offers at a field. | PARTIAL — Ring, label, pointer and field offers exist. No design for dismissing a guide label or Show guidance: prototype a labeled close/restore control using Button, retaining the instruction in the panel. Track real targets; never implement static coordinates from the mockups. |
| MVP · Browser understanding and controlled execution MVP-03/06; HLP-01–02; ACT-01–05 | Website Guidance.dc.html: 02–04; Dock.dc.html: 02 States; Conversation.dc.html: 05 Cards (visible feedback only). Flow Map.dc.html: S19–S35 (examples). | NONVISUAL CORE — No design file specifies observation, grounding, action validation, cancellation, authorization or duplicate prevention. Implement the PRD contracts. Use these components for progress/clarification. Replace old repeated read/fill confirmations with task-level authorization; user still activates sign-in, Verify and payment submits. |
| MVP · Connect Google and manage its lifecycle MVP-04; ACC-01–06; DATA-06 | Accounts.dc.html: 01 Flow, 02 Before connecting, 03 Signing in on the provider's page, 05 Permissions and sharing. Flow Map.dc.html: S10–S11, S14. | PARTIAL — Connection invitation and provider handoff exist. Use actual provider-owned OAuth screens, not mock Google forms. Skip other-provider choice, S12 password saving and S13 caregiver sharing. No complete reconnect/disconnect, revoked/expired grant or failed-consent designs: prototype concise cards/actions with account identity retained. |
| MVP · Find and summarize the bill MVP-05; BILL-01–02; ACC-05; DATA-01/03 | Flow Map.dc.html: S15–S18. Conversation.dc.html: 05 Cards, 06 Item row, 07 Answers. Full Screen.dc.html: 02 States. | PARTIAL — Bill result, bill card and source preview exist. Include service period and due date separately per PRD. Prototype ambiguous/no-result/missing-field variants using the same card and answer elements. Current-task facts suffice; no saved-profile editor. |
| MVP · Open biller and sign in manually MVP-05; BILL-03–04 | Flow Map.dc.html: S19–S25. Accounts.dc.html: 06 Offers at a field. Website Guidance.dc.html: 02 Guide label, 03 Placement, 04 Pointer. Side Panel.dc.html: 01–02. | DIRECT happy-path references — Adapt to the configured biller, task-authorized navigation and manual password entry. User taps Sign in. Wrong credentials and unsupported challenges have no complete flow design; use the recovery patterns below. No password-vault dependency. |
| MVP · Retrieve and fill a verification code MVP-05; BILL-05 | Flow Map.dc.html: S26–S27. Accounts.dc.html: 06 Offers at a field. Website Guidance.dc.html: 02 Guide label. | PARTIAL — Code offer/fill/Verify are shown. Follow the PRD's uniquely matched Google-code fill and user Verify. Prototype missing, expired, ambiguous and unavailable-Google cases with guidance plus conversation choices; those branches lack complete screen sequences. |
| MVP · Match account, amount and existing payment status MVP-05; BILL-06–07/09 | Flow Map.dc.html: S28–S30, S33. Website Guidance.dc.html: 02 Guide label. Conversation.dc.html: 05 Cards, 07 Answers. | PARTIAL — Matching, activity and autopay examples exist. Reuse confirmed facts; make autopay conditional. Prototype mismatch, already-paid/scheduled and unavailable-activity outcomes with warning/status cards. Do not require every website to expose the same screens. |
| MVP · Prepare, review and submit payment MVP-05; BILL-08/10 | Flow Map.dc.html: S31–S32, S34. Side Panel.dc.html: 02 States. Website Guidance.dc.html: 02 Guide label. Conversation.dc.html: 05 Cards. | PARTIAL — Existing-method selection, amount/date and user-submit review exist. Show actual fees and unresolved changes per PRD. New-method entry/vault is outside MVP; prototype a manual-continuation explanation if needed. The example provider page is a test fixture, not an Grace-owned payment form to impose on real sites. |
| MVP · Wait for outcome and finish MVP-05/06; BILL-11–12; HIS-01–02 | Flow Map.dc.html: S35–S36. Conversation.dc.html: 05 Cards (receipt). Dock.dc.html: 02 States (Done). Side Panel.dc.html: 02 States (done). | PARTIAL — Waiting and confirmation exist. Adapt copy to verified provider evidence and source link. No complete unknown-outcome or local-save-failed variants: prototype them without implying payment failed or retrying payment. Local receipt duplication and full history are not MVP dependencies. |
| MVP · Recovery across the workflow MVP-06; REC-01–07; TURN-08 | Side Panel.dc.html: 02 States (problem/paused/carry on). Conversation.dc.html: 05 Cards, 07 Answers. Website Guidance.dc.html: 02 Guide label. Dock.dc.html: 02 States. | PARTIAL / REUSABLE ELEMENTS — No comprehensive recovery flow designs for network/cloud failures, changed sites, manual progress, restart, unsupported source, lost outcome or cancellation. Agent may compose each required state from these elements with a specific explanation and viable Retry/manual/end action. Keep distinct failure causes and never replay an uncertain submit. |
| MVP · Persistence, secrets and developer evidence MVP-06/07; §12; SEC-01–04; REL-01–02; QA-01–03 | No dedicated design file. Conversation.dc.html: 05 Cards and Dock.dc.html: 02 States can display user-facing failures. | NONVISUAL CORE — Implement checkpoint storage, sensitive-data exclusions, event correlation and minimum developer logs from PRD. No diagnostics viewer is designed; a functional internal prototype may be generated if needed. Visual screens do not prove storage, security, speech or browser integration is complete. |
| PILOT · Independence measurement and full debugging TRACE-01–04; PILOT-01–08; GATE-10/13 | No design available for study capture, pilot reporting or a trace viewer. | NO DESIGN — Implement PRD events, task/support attribution and trace access. If a pilot capture/reporting interface is needed, the agent may prototype it; do not confuse the senior helper UI with an engineer's diagnostic console. Retain completion-with-Grace and independent/Grace/caregiver support measures; a polished dashboard is not an MVP blocker. |
| PILOT · Real-world validation and operational readiness QA-04; GATE-09/12; Phase E | Flow Map.dc.html: S15–S36 is an example scenario only; existing component sheets supply the visible UI. | NONVISUAL / PARTIAL — No complete designs for real-biller variability, pilot enrollment/support or rollout tools. Generate required prototypes and test with the chosen real biller and seniors. Mock recognition and mock websites in the supplied files are not evidence of functioning integration. |
| LATER · Passwords, payment vault and saved personal data DATA-02/04/05/07; later DATA-01/03/06 | Accounts.dc.html: 04 Password manager, 06 Offers at a field. Flow Map.dc.html: S12. Conversation.dc.html: 05 Cards; Button.dc.html. | PARTIAL — Save-password prompt and field offers only. No complete profile CRUD, Passwords search/reveal/unlock/update/delete, multiple-card management or coordinated autofill designs. Agent may reuse cards/forms/actions to prototype after this scope is prioritized; do not build these as MVP prerequisites. |
| LATER · More connectors, multi-account and caregiver sharing Later ACC-01/04/06; §7 | Accounts.dc.html: 01 Flow, 02 Before connecting, 05 Permissions and sharing. Flow Map.dc.html: S09, S13. | PARTIAL — Provider picker and caregiver invitation are examples. No complete other-provider integrations, multi-account management, browser-email fallback or caregiver access flows. Prototype missing views only when scheduled; official authentication remains provider-owned. |
| LATER · Multiple open tasks SUR-04; later SUR-01/03, TURN-07 | No chooser design available. Reusable: System Surfaces.dc.html: 02 Grace tab; Full Screen.dc.html: 01 Anatomy; Conversation.dc.html: 06 Item row; Button.dc.html. | NO DESIGN — Prototype badging and an in-chat open-task area or left panel, with task identity/status and selection. Include empty, long-list and duplicate-name states. Do not invent a website banner or make this a dependency of single-task MVP resume. |
| LATER · Shortcuts and richer history/recall SHC-01–03; HIS-03–04 | System Surfaces.dc.html: 04 Home screen, 05 Saving shortcuts, 06 Coming back later. Flow Map.dc.html: S37–S40. Conversation.dc.html: 05 Cards, 06 Item row. | PARTIAL — Save-shortcut choices, home tiles and later receipt recall exist. No complete shortcut rename/remove/repair/overflow, activity management/deletion or missing-source states. Prototype those with existing rows/cards/actions; source records remain authoritative. |
| LATER · Languages, specialist accessibility, wake and branding Later ONB-01–02; §11; GATE-06/07 | Onboarding.dc.html: 01 Flow, 03 Speaking pace, 04 Text size. Flow Map.dc.html: S02. Foundations.dc.html: 04 Elevation and motion, 06 Accessibility rules. System Surfaces.dc.html: 03 Wake screen. | PARTIAL — Language choices and accessibility notes are not complete localized, TalkBack/switch or wake-word experiences. Those require later design/testing. Core readability stays MVP. Brand Directions.dc.html is referenced by the index but is absent from the supplied package; no final brand design is available. |
| LATER · Calendar, schedule and reminders | No design available in this package. | NO DESIGN / OUT OF CURRENT BUILD — These are future product areas. Existing conversation/cards/choices can seed later prototypes, but this bill-payment helper PRD does not authorize implementing them. |

# Screen Share PRD

## Oct 19, 2026 · @Camilla

## **Scope and principles**

Screen sharing lets a helper see and act on the senior's Grace tablet from their phone. It's mainly for unblocking a task Grace couldn't finish, but either of them can start a session anytime. Sources: Companion App Chat Log (exported 19 Oct 2026\) and Screen Share Prototype. Reference files: Unblock Flow, Shared Control Map, Mirror Options (E), Dock, Grace Tablet Prototype. This doc covers behavior and rules; visual design and exact copy live in the Screen Share Prototype. The tablet follows the standard Grace panel and dock designs.

The helper's companion app (Home, Needs you, task pages, Calendar, Grace chat, Settings and its visual rules) has its own doc, [Companion App Requirements](https://claude.ai/artifact/GY2MWuNLvt99U89o1EFYfP). This doc keeps only the parts of it that start, shape or follow a screen-sharing call.

* **Senior:** the older adult using the Grace tablet. It's their screen and their session.  
* **Helper:** someone listed under People & access, usually an adult child, using the companion app on their phone.  
* **Grace:** the AI assistant that works through tasks on the tablet.

Principles:

* **The senior is in charge.** Nothing happens on their tablet without their say. Grace asks before she acts or brings in the helper, silence counts as no, and nothing ends or hands over on its own. The senior or the helper can stop Grace at any time.  
* For example: no answer counts as a decline (R4); postponing never escalates (S4).  
* **Familiar over novel.** Borrow patterns people already know, so no one learns something new under stress.  
* For example: the request reads as a call (R3); the helper types on their phone's standard keyboard (K1).  
* **One shared reality.** Both people see the same screen and always know who did what.  
* For example: every action carries the actor's name (A1); changes of control are announced (C3).  
* **Warn, don't block.** Trust the helper. Show who did what instead of adding extra approval steps.  
* For example: the helper can pay without a second approval, because the senior was told up front (P2, R5).  
* **Show, don't tell.** Prefer on-screen cues, like name labels and outlines, over written notices.  
* For example: name labels show who's acting (A4); a short notice announces each change of control (C3).  
* **One thing at a time.** Each screen has one focus, with nothing competing for attention.  
* For example: the joining state shows one card and nothing else (J1); only one keyboard shows at a time (K1).  
* **Looking is free.** Exploring never changes anything. Only a deliberate tap or typing does.  
* For example: scrolling or zooming never changes control (C4); a long-press points without taking control (C6).  
* **Control follows the hands.** Whoever touches the screen is in control, with no modes or buttons to manage.  
* For example: whoever tapped last has control (C1); there's no keyboard button (K2).  
* **People talk, Grace steps back.** When two people are in a session, Grace makes room for them.  
* For example: Grace stays silent and writes instead (G3); her chat closes when sharing stops, so a call is just a call (G7).  
* **One pattern per job.** The same kind of moment looks the same everywhere, on both devices.  
* For example: attribution works the same in both directions (A3); the call controls are the same on both devices (V1).  
* **Simple, clear, concise copy.** Say the least that does the job, in plain words.  
* For example: the request tells the senior one thing (R5); Grace's pre-call summary is a short paragraph (S8).  
* **Just in time.** Give information at the moment it's needed, not up front.  
* For example: Stop sharing appears once sharing starts, not in the request (R5); step-by-step detail shows in Grace's chat once the call starts (S7).

## **Starting a session**

| ID | Device | Requirement |
| :---- | :---- | :---- |
| S1 | Both | Either the senior or the helper can start a session. Calling counts as the caller's consent, so only the receiver needs to accept or decline. Whichever way the call goes, the senior sees what sharing allows before it starts (R5). |
| S2 | Both | Screen sharing is a per-person permission in People & access, off by default. Only people who have it can start or receive a share. It includes everything a share allows: seeing the tablet, tapping and typing, paying and submitting forms on the senior's behalf, and having Grace fill saved logins (P3). It doesn't include viewing saved passwords, which is a separate permission. Whoever grants it sees this list first. |
| S3 | Both | The helper can call even if the senior isn't at their tablet. |
| S4 | Tablet | If the senior gets stuck mid-task, they can postpone it or ask the helper for help, including asking them to call back when they're free (S5). Grace notifies the helper only when a task is blocked or the senior asks for help. It's a notification, not a call, so it can carry the task details. On the helper's phone it's a standard notification marked time sensitive, showing what's needed, the amount and the deadline. Tapping it opens the task's page (S8); pressing and holding it offers Call Mom and a reminder. Design: iPhone lock-screen notification with the Grace app icon; title "Mom asked for help". |
| S5 | Tablet | The senior can call the helper anytime, about a specific task or in general: by asking Grace in chat, or with Get help on a task in Tasks. Get help assumes nothing: Grace suggests the person most likely to help and says why (their role in People & roles, or who has helped with this kind of task before), and explains what they'd do (join on a call, see the screen and help finish). Anyone else with screen sharing (S2) is one step away under Someone else. Grace refers to people by name and relationship, never by a group label like "care team", and doesn't claim someone is free. Before anything goes out, Grace confirms who, why and what type of call, including what sharing allows (R5), and offers to let that person know instead, so they call back when they're free (a notification, S4). If the senior already named someone in chat, Grace skips straight to that confirmation. Grace can also suggest it herself, which is the more likely case: when a task is blocked on something she can't do and only the senior or a helper can (a code on the senior's phone, a choice only family should make), she says why and suggests a specific person, the same way. She suggests once per blocker; if the senior says not now, she doesn't ask again for it, and the senior can still ask anytime. Nothing is sent until the senior says yes. The senior answers like any other question: by voice, or with answer chips in text mode. Design: Grace's questions with answer chips ("Yes, ask Susan", "Someone else", "Not now", then "Call Susan now", "Ask her to call me", "Not now"); Get help joins Resume and Cancel on a paused task's card; while it rings, the tablet shows a full-screen calling screen with Cancel (R2). |
| S6 | Phone | A stuck task, or one the senior asked help with, reaches the helper in the companion app, under Needs you on Home ([Companion App Requirements](https://claude.ai/artifact/GY2MWuNLvt99U89o1EFYfP), C6 to C10). Tapping the help notification (S4) opens the task's page (S8). When another helper is already on a call with the senior about it, the companion app says so and offers Call anyway, which interrupts their call. Before the senior's tablet rings, the app checks whether another helper has just started; if so the helper sees "Tom just started helping" with Leave it or Call anyway, instead of a ringing screen. |
| S7 | Phone | The helper can start a session anytime: about a specific task, with View screen on its page (S8), or in general, from the senior's status card on Home ([Companion App Requirements](https://claude.ai/artifact/GY2MWuNLvt99U89o1EFYfP), C3 and C4): View screen opens straight on her screen, and a Voice or Video call can switch to it with Screen in the call controls. Voice, video and her screen are modes of one call, one at a time: video and screen sharing never run together, so turning on her screen turns video off, and switching to video asks before it stops sharing (V1). The helper only ever views the senior's screen, never shares their own. In a general call Grace has no task: she waits, and says she's there if needed. If the senior's tablet is offline, seeing her screen isn't possible and the action becomes Notify me; Voice rings her cell. |
| S8 | Phone | Before calling about a task, the helper sees the task's page in the companion app ([Companion App Requirements](https://claude.ai/artifact/GY2MWuNLvt99U89o1EFYfP), C11 to C14): where it's stuck, what will get the senior unstuck, and View screen as the main action, which rings her tablet; nothing is shared until she answers. The page leaves out state Grace handles on join, like a timed-out sign-in (G8). If the senior declined or didn't answer, the page shows it with a reminder option (R8). |
| S9 | Tablet | Grace never shares the screen with anyone who doesn't have screen sharing (S2), however the senior asks. If the person is a contact without it, Grace says so plainly and offers a normal call without sharing, or someone who can help with the screen. If the person isn't a contact, Grace says she can't call them and offers who can help. If the senior was told to share by a caller, an email or a message ("the bank said to let him see my screen"), Grace refuses, says it's very likely a scam, tells the senior not to share any codes, lets the trusted helpers know, and offers to call one. Screen sharing can't be granted mid-task or by voice; it changes only in People & access, and the trusted helpers are told when it does. For example: "Bill can't see your screen. Only Susan and Tom can. I can call Bill without sharing your screen, or ask Susan to help with this." |

## **The request**

| ID | Device | Requirement |
| :---- | :---- | :---- |
| R1 | Both | Voice is built in. Once the receiver accepts, both people see the same screen and talk in the app, with no separate phone call. Either person can mute at any time (V1). |
| R2 | Both | While the request is waiting, the caller can see that it's ringing. |
| R3 | Both | An incoming request interrupts whatever the receiver is doing and can't be missed. It reads as a call and names the caller, and the task if there is one. On the helper's phone, it uses the phone's own call screen (CallKit on iPhone), which the app can't redesign: the caller name carries the task ("Mom · Property tax"), and the full task summary (S8) shows in the app once the call connects. On the tablet, it's a full-screen takeover styled like an incoming call. Design: iPhone call screen with Decline and Accept; after Accept, a connecting screen with the task summary. |
| R4 | Both | The receiver can accept or decline. If there's no answer within a minute, it counts as a decline. |
| R5 | Tablet | Before sharing starts, the senior is told one thing: the helper will be able to tap, type and pay. If the senior is calling, they see this before it rings. Everything else shows when it's needed, like Stop sharing in the call controls once sharing starts (V1). |
| R6 | Tablet | **P0: the request rings on the tablet like a call (R3). P2: after a few rings, the ring pauses and Grace says who's calling, why, and how to answer ("Susan is calling to help with the property tax. Do you want to pick up?"), then the ring resumes. While it rings, the senior can answer or decline by voice. Before sharing starts on a spoken yes, Grace says what the helper will be able to do (R5).** |
| R7 | Tablet | When the senior declines, Grace confirms that the helper has been told. |
| R8 | Phone | If the senior declines, the helper is told and can ask again later. |
| R9 | Tablet | If the senior calls and the helper declines or doesn't answer, Grace tells the senior in her chat that the helper has been told they need help, and stays where the task stopped. The helper sees a declined or missed call with Call back, and the task stays under Needs you on their Home. |

## **Joining**

| ID | Device | Requirement |
| :---- | :---- | :---- |
| J1 | Tablet | While the helper is joining, the tablet shows only that, and Grace waits (G8). In the senior's first three sessions, that wait carries three short tips, the senior's version of the helper's (J4): the helper will see your screen, and anything they tap shows their name (A1); you're still in charge, touch the screen anytime to take over or say "Grace, stop" (C2, C5); and you can stop sharing anytime from the call controls at the bottom and keep talking (V1, E1). The tips stay until the senior finishes or skips them, even if the helper connects first; the status above them changes to say the helper has joined. After three sessions, the joining card shows only that the helper is joining. Design: the screen dims behind one card at a time, with Next and Skip as full-size buttons (no swiping needed), and dots for progress. The call controls (V1) appear at the bottom once the helper is connected. |
| J2 | Tablet | Once connected, the senior can always see that sharing is on, and who can see it, and can reach the call controls (V1) from anywhere. The indicator only tells; it has no buttons, so Stop sharing lives in one place, the call controls. It stays the same when control changes (C3), and goes away the moment sharing stops. Design: a slim strip across the top, "Susan can see your screen", like the system's screen-sharing indicator; the shared call controls at the bottom, in the same place as on the phone. The helper's mirror leaves the strip out (V8). |
| J3 | Tablet | Grace's chat notes that the helper joined. |
| J4 | Phone | In the helper's first three sessions, once the call connects, they see three gesture tips (pinch to zoom, tap to take control, hold to point) and can swipe through or skip. The tips also mention that everything they do on the tablet is labeled with their name (A1). Meanwhile, the senior sees that the helper is joining shortly (J1). Design: a three-part swipeable card with Skip. |

## **Screen layout**

| ID | Device | Requirement |
| :---- | :---- | :---- |
| V1 | Both | These are all the call controls, the same on both devices and in the same place: mute, stop or start sharing, video and end, plus volume on the tablet. Video is always visible and always tappable. Tapped while the screen is shared, it asks for confirmation before stopping sharing and switching to video, with two choices: switch, or keep sharing. That way it never looks dead, and nobody ends sharing by accident. Design: tablet labels follow the senior design principles; phone labels follow standard call-screen conventions. The controls sit at the bottom of the screen on both devices. |
| V2 | Phone | The helper holds the phone upright and sees a live copy of the tablet screen (the mirror), Grace's chat below it, and their call controls at the bottom. Grace's chat can be collapsed or dragged up to full screen (G9). While the keyboard is open, only what they're typing into shows (K6). |
| V3 | Phone | When the helper joins, the mirror shows the whole tablet screen, so they see the full picture before zooming in. |
| V4 | Phone | The helper can zoom and move around without affecting the tablet. While they're zoomed in, a Fit chip shows on the mirror; one tap zooms back out to the whole tablet screen (V3), and the chip hides again. It also shows after the view moves to a field for typing (K4). Design: a small dark chip in the mirror's top-right corner. |
| V5 | Phone | A tap on the mirror lands on the same spot on the tablet. Tapping never moves the helper's view. |
| V6 | Phone | The helper's call controls (V1) stay in one place at the bottom of the screen, and hide only while the keyboard is open (K6). Design: a fixed bar, not floating buttons. |
| V7 | Phone | Grace's chat on the phone mirrors the tablet's chat, with the same elements: the header with the task's progress strip, her messages, answer chips and the dock. It doesn't zoom with the mirror, and the helper can type to, talk to and stop Grace from there. Design: the tablet's components at the same style and proportions, sized for the phone; the header and the dock each become one row. |
| V8 | Phone | When Grace's panel is open on the tablet, the mirror shows only the page, and her chat appears once, in the helper's Grace chat (V7), never twice. The mirror also leaves out the tablet's sharing banner: it's for the senior, and the helper has their own call controls (V1). |

## **Control and handover**

| ID | Device | Requirement |
| :---- | :---- | :---- |
| C1 | Both | Only one person controls the screen at a time: whoever tapped last. |
| C2 | Both | A tap takes control and does whatever was tapped, in the same tap. There's no separate button for taking control. |
| C3 | Both | Every change of control is announced to the other person with a short notice. There's no persistent indicator of who has control; name labels on each action (A1) and the notice cover it. It isn't posted to Grace's chat. |
| C4 | Both | Scrolling, dragging or zooming never changes control. |
| C5 | Both | Either person can stop Grace by tapping Stop while she's working (C2). She stops at the current step and doesn't continue until someone asks her to. |
| C6 | Phone | A helper's long-press points at a spot for the senior, without taking control. Design: hold for half a second. |
| C7 | Both | While Grace is working, the only tap that does anything is Stop (C5). This is the one exception to C2, so a stray tap can't interrupt her mid-step. |
| C8 | Phone | When the helper has control, dragging past the edge of their view scrolls the senior's page. |

## **Attribution**

| ID | Device | Requirement |
| :---- | :---- | :---- |
| A1 | Both | Every action shown to the other person carries the actor's name. Your own actions aren't labeled. Labels and markers stay the same readable size on screen whatever the zoom level, so they're always visible. Design: each person, and Grace, has one color used for all their labels on both devices. |
| A2 | Both | One action gets one label, never two. |
| A3 | Both | Attribution works the same in both directions. |
| A4 | Both | Each person can always see where the other tapped, which field they selected, and who is typing in it. |
| A5 | Both | Both can see where Grace is acting while she navigates. |
| A6 | Both | Grace's chat records key events: helper joined, helper stopped Grace, helper paid. The task's Activity history keeps the same key events. |
| A7 | Tablet | The senior can see where the helper is pointing. Design: the pointer fades after a few seconds. |

## **Keyboard and typing**

| ID | Device | Requirement |
| :---- | :---- | :---- |
| K1 | Both | Whoever has control types on their own device's native keyboard. Only one keyboard shows at a time. |
| K2 | Both | The keyboard opens only when the person in control taps a text field, or taps Type to message Grace; there's no separate keyboard button. It never opens on its own: not while Grace types during a task, not when she hands a step back, and not after she replies in text mode (where the standard chat opens the composer by itself). |
| K3 | Both | The keyboard closes on Return, which submits the field (or the form, on its last field); when the person taps outside the field; or when control passes to the other person. |
| K4 | Both | The keyboard never covers the field being typed into. The tablet page moves up, and the helper's view moves to the field; the helper can still move around. |
| K5 | Phone | Typing into a field on the tablet feels the same to the helper as typing into that field on their own phone. For example, a verification code field brings up the number pad. |
| K6 | Phone | While the keyboard is open, the helper sees only what they're typing into. Typing into a field on the tablet, they see the mirror; typing to Grace, they see her chat. Call controls hide while the keyboard is open and come back when it closes (K3). Design: Grace's chat fills the space above the keyboard, then returns to its usual height. |

## **Grace during sharing**

| ID | Device | Requirement |
| :---- | :---- | :---- |
| G1 | Both | Grace never gives control to the helper on her own. |
| G2 | Both | Stop is always available while Grace is navigating. Design: the standard Grace dock. |
| G3 | Both | **Grace stays silent for the whole call. While the screen is shared, she replies in writing and addresses each person by name. She speaks again once the call ends. Either person can talk to Grace by tapping Talk in her dock, which gives them control (C2), or type to her (G4). Grace listens to one person at a time. Their voice goes to Grace instead of the other person, and both docks show who she's listening to. What they say appears in her chat as their message. Design: the dock status reads "Listening to Susan" with a lilac indicator. While the helper talks to Grace, her mute control reads "Mic to Grace".** |
| G4 | Both | When someone types a message to Grace, both people see it in her chat as it's being typed, labeled with the typer's name. Return sends it, and the name stays on the sent message. Spoken messages (G3) and answers picked from Grace's answer chips are labeled the same way. Design: the standard chat reply bubble, with the person's name above it in their color (A1), only while the screen is shared. |
| G5 | Both | If an action can't go through, Grace says why in her chat (for example, the code needs six digits). |
| G6 | Both | **P0: when the task is done, Grace confirms it in her chat right away, and the task leaves Needs you and shows as done in What Grace did, the lasting record (see the Activity spec). Sharing stays on (E3). P1: Grace's confirmation includes the essentials, like the amount and confirmation number.** |
| G7 | Both | Grace's chat shows only while the screen is shared. When sharing stops, her chat closes on both devices and the screen shows just the call. It comes back when sharing starts again. |
| G8 | Both | Grace does nothing until the helper has joined. Then she checks whether the task can pick up where it stopped. If it can without her acting (the page is still open, the session and any code are still valid), she waits at that point: the label on the screen says what's needed, and the status says whose turn it is (G10). If getting back needs her to act (the session timed out, the code expired, the browser closed), she says what she'll do and asks, with two answers: Grace goes ahead (assisted), or the people do it themselves (unassisted). She does nothing until someone answers. If the question is about something showing on the tablet screen, it appears as a label on the page (G12); otherwise it goes in her chat. With no task, she stays quiet until asked. After that, everything follows the standard Grace task flow on the tablet, mirrored to the phone. For example: "The bank page timed out. I can sign back in and get a new code sent to your cell." with "Yes, go ahead" and "We'll do it". |
| G9 | Phone | The helper can drag Grace's chat to any height between collapsed (the header only) and full screen (covering the mirror), and it stays where they let go. Near either end it settles there. Until the helper drags it, the chat sits at its usual height, fitted to Grace's latest turn and the dock; a height they choose stays put. A tap on the handle steps the chat down: from full screen to its usual height, and from any other height to collapsed. From collapsed, a tap brings it back to the height it was collapsed from. Apart from the keyboard (K6), it never changes height on its own. When sharing stops and starts again, the chat comes back at its usual height. The chat follows new messages unless the helper has scrolled back to read; then it stays where they are. A dot on Grace's logo shows there's something new they haven't seen, whether the chat is collapsed or scrolled back, and clears once they reach it. While collapsed, Stop shows in the header whenever Grace is working (G2). Design: drag the handle or the header. |
| G10 | Both | While the screen is shared, the status in Grace's dock always says who she's waiting on. Each device says "Your turn" to its own person and names the other ("Mom's turn. I'll wait.", "Susan's turn. I'll wait."). While Grace listens, it names who she's listening to (G3). |
| G11 | Phone | While the screen is shared, the helper starts in text mode, so when Grace asks a question that has answers, they see her answer chips. Tapping Talk switches them to voice, and Type switches them back (G3, G4). |
| G12 | Both | When Grace asks about something on the tablet screen ("Is this your account?", "Use this code?"), the question and its answers appear only as a label on the page, next to what it's about, as in the standard Grace-assisted experience. Her chat doesn't repeat it, and records the outcome once it's answered, naming who answered (A6). The helper answers from the mirror. Questions not tied to the screen go in the chat with answer chips (G11). |
| G13 | Both | When an action fails because something timed out (a code expired, a session ended, the site asks to sign in again), whoever acted (the helper, the senior or Grace), Grace handles it the same way. The site's own message shows on both screens. Grace explains in her chat what failed and what it means (G5), and if she was the one acting, she stops and doesn't retry. If it was a payment, she first finds out whether it went through, and never offers to pay again until she knows it didn't; if finding out means opening something, she asks first. Then she offers the same choice as when the helper joins (G8): she gets them back, or they do it themselves. Nothing happens until someone answers. She also says what was lost, like a code that can't be used again. For example: "The bank code expired, so the payment didn't go through. I can sign back in and get a new code." |

## **Payments and passwords**

| ID | Device | Requirement |
| :---- | :---- | :---- |
| P1 | Tablet | When the helper pays, Grace's chat on the tablet says so. |
| P2 | Phone | The helper can pay during a share. There's no second approval step in MVP, because the senior was told up front and its an assumed trusted source that was already granted permissions during onboarding. |
| P3 | Both | Saved logins are filled by Grace on the tablet, whoever is in control; the helper only ever sees dots. The helper can't use the tablet's own password suggestions: the tablet keyboard is hidden while they have control (K1), and device autofill needs the senior's face or passcode. If a detail isn't saved, the senior types it, or a helper with password access looks it up in the companion app behind an identity check (Apple model). If the senior opens her password manager during a share, the helper's mirror shows a "private screen" placeholder until she closes it. |

## **Ending a session**

| ID | Device | Requirement |
| :---- | :---- | :---- |
| E1 | Both | Either person can stop sharing the screen and keep talking. |
| E2 | Both | Either person can end the session, which ends both the screen and voice. |
| E3 | Both | Neither happens on its own when the task is done. |
| E4 | Both | After the screen stops, either person can start sharing again without a new call. |
| E5 | Both | Stop sharing and End are always available to both people. |
| E6 | Both | After the session ends, the helper can start a new one, and Grace's chat says the helper has left. |
| E7 | Both | If sharing stops, the session ends, or the call drops (including the tablet going offline) before the task is done, the task pauses where it is. It stays under Needs you on the helper's Home, and Grace picks it up from the same step when sharing restarts or the senior comes back to it. |

## **Out of MVP**

* Video while the screen is shared. Video is available once sharing stops (V1).  
* Double approval for payments.  
* Grace speaking aloud during a share.  
* A detailed, action-by-action audit log of a share. MVP records key events only (A6).  
* Recovery after a dropped call, like reconnecting automatically. In MVP, a dropped call ends the session and the task pauses (E7).  
* Pointing by the senior. In MVP only the helper can point (C6, A7).  
* Richer pre-call context (S8): when the senior plans to come back to a task, whether another helper is already on it, and a separate "have ready" list.  
* Starting a screen-share call from the tablet's contacts. In MVP, the senior calls through Grace or from Tasks (S5).

## **Open questions**

None right now. For engineering: how Grace tells that a page, session or code has expired (G8, G13).

# Companion App Requirements

## Oct 21, 2026 · @Camilla

## **Scope**

The companion app is the iOS and Android phone app (`apps/companion`) for the people who help a Grace user (here, Susan helping her mum, Margaret). It answers three questions: is Mom okay, does anything need me, and what's coming up. It also handles one-time pairing, Care Plan visibility (`On her own` / `With her OK` / `Without waiting`), sending 4 media kinds (Photos, Short clips `<= 3` min, Radio stations up to 6, and Shows via YouTube link), and — when `GRACE_ENABLE_VIDEO_CALLING=true` — starting a call.

The call itself (ringing, joining, the shared screen, control, Grace during the call and ending, gated by `GRACE_ENABLE_VIDEO_CALLING=false` and `GRACE_ENABLE_REMOTE_CONTROL=false` with `remoteControlEnabled => videoCallingEnabled` and the `<150ms` Stop kill switch) is covered in Screen Share Requirements and `spec/shared/calling.md`. This section covers everything around it. Requirement IDs here start with C so they don't clash with the S, J, V and G IDs there.

The working prototype is `prototype/companion.html` (and Helper Phone Layouts).

## **Structure**

| ID | Requirement |
| :---- | :---- |
| C1 | The app has **three primary tabs** on iOS and Android, named by what the helper is doing: **Home** (`home`), **Calendar** (`calendar`), and **People** (`people`), plus **My page** behind the "You" tile and a one-time **Pairing** flow. There is no Grace chat tab on the phone and no separate Connect tab; calling (when `GRACE_ENABLE_VIDEO_CALLING=true`) starts from Home or from a task. |
| C2 | Home is where the helper lands. Top to bottom: a large Home title (every tab root has one, as in iOS, so content never starts right under the status bar), the senior's status card, Needs you, and Later today (the next three events, leaving out daily reminders, each with a one-line detail, each opening its details, with Calendar ›). There's no activity section on Home; the log lives in the Grace tab (C15). Home has no page header; the status card is its header. Once nothing is left today, Later today says "Nothing else today." and a Tomorrow section shows the next day's one-off events (daily reminders left out), or "Nothing planned" if there are none. Event times show the start with the end beneath it. |
| C3 | The status card shows her name, photo with an online dot, and one status line: when she last talked to Grace ("Talked to Grace 20 min ago"); the green dot on her photo already says the tablet is on, and the line switches to "Tablet offline since 3:40 PM" when it isn't. The card is the one lilac-soft surface on Home, so it reads as the hero above the other cards. Who is with her right now lives only here: when another helper is on a call with her, the line says so ("On a call with Tom · helping with property tax", with a live dot) and opens that task. Tapping her name or photo opens Margaret's page (C15). The card has no day summary; anything that needs a person is in Needs you. |
| C4 | The card offers two ways to reach her: Call and View screen, each with its icon. Call is a voice call; video is a control inside the call, not a separate button. View screen is for general help on her tablet that isn't tied to a task ("how do I do this?"); it rings her tablet and opens on her screen. The same label is used on task pages, and in a call the control is Screen. Video and her screen never run together: turning on her screen turns video off (Screen Share Requirements V1). If her tablet is offline, View screen is grayed out and Call rings her cell. Design: one compact row of two equal buttons, icon beside the label. |
| C5 | The card isn't sticky; it scrolls away like a large title. Option if research shows frequent check-in calls: a slim bar with her photo, name, status dot and call icons appears once the card scrolls off. |

## **Needs you**

| ID | Requirement |
| :---- | :---- |
| C6 | A paused task, one the senior asked for help with, or something Grace couldn't finish on her own is a state, not an event. It lives on Home under Needs you, never on the Calendar. Needs you lists only what needs this helper, ordered by urgency: whether the senior asked, the deadline, then how long it's been waiting. The Home tab carries the count. When nothing is waiting, it reads "Nothing needs you. Grace will tell you if that changes." |
| C7 | Each row has three lines with fixed jobs: the task ("Pay property tax"); what it needs ("Needs a code from her bank"); then what happened and when, followed by the deadline if there is one ("Paused 3 hrs ago · \$1,284.50 due Friday", "Paused 2 days ago"). When the senior asked, her ask replaces the pause ("Mom asked 3 min ago · \$1,284.50 due Friday"). Durations, not timestamps; no "No deadline". On Home the row is shortened to two lines plus a short tag on the right: the deadline if there is one, otherwise when it paused. The tag's color shows urgency: red when it's overdue ("3 hours late"), amber when it's due today or Mom asked ("Due 6 PM", "Mom asked"), gray when it's due later ("Due Fri") or has no deadline ("Paused Mon"). The full third line shows on the task page. Design: the icon tile shows state (amber for anything waiting on a person) and the tag shows urgency (red overdue, amber due today, gray otherwise), with no row tint; rows are ordered most urgent first. This replaces the earlier rule that color never shows urgency. |
| C8 | When another helper picks a task up, it leaves Needs you, but never without context: the row shows "Tom picked this up" for a moment, then fades, and from then on it lives in the senior's status line (C3). If that helper's call ends before it's done, the task returns to Needs you as it was; the attempt goes in its history, not its status. When it's done, the row shows "Done with Tom's help" for a moment, then leaves; it's recorded in Activity. |
| C9 | A helper can take a task off their list from its page with Dismiss, which offers Mark done and Remove from my list: Mark done marks it done for everyone, and Grace checks with the senior that it went through; Remove takes it off this helper's list only, it stays with the senior, and Grace can ask someone else. Both leave a line in Activity and can be undone from the task page (Undo). |
| C10 | The help notification goes only to the person the senior approved (Screen Share Requirements S4, S5). Anyone who opens the task later lands on its page, which shows its current state, so a task someone else is handling never looks unclaimed. |

## **Task page**

| ID | Requirement |
| :---- | :---- |
| C11 | The task page carries only what a helper needs to unblock someone. Under the page title, one status line for the whole task. Then one list: the task and its stakes ("\$1,284.50 to Essex County" / "Property tax · due Friday"); the blocker and what gets her unstuck ("Needs a code from her bank" / "The code went to Mom's phone and she can't find it. Grace can ask for a new one once you're on."); and What happened ("4 steps since 9:05 AM"), which expands the timeline in place. Nothing else: no reassurance about what isn't needed, and no state Grace handles on join (timed-out sign-ins). |
| C12 | The status line is about the whole task and only changes when the task's state does: Paused ("Paused · 3 hours ago", amber), someone's helping ("Tom is helping · on a call since 3:52 PM", green, live dot), done, with who finished it ("Done with Tom's help · 4:05 PM", "Done by Grace · yesterday 4:12 PM"), or taken off this helper's list ("Not on your list", "Done · marked by you"). A helper trying and not finishing is history, not status. When done, the blocker row becomes the receipt ("Paid" / "Confirmation \#88213"). |
| C13 | Two buttons sit directly under the list: the main action first, then Dismiss (C9). The main action follows the blocker; for something on her tablet it's View screen, which rings her tablet (Screen Share Requirements S7). If her tablet is offline it becomes Notify me. If another helper is on a call with her it becomes Call anyway, styled as secondary, because it interrupts them. Button copy is short, direct and verb-first, two words where possible. Design: full-width, equal size, primary filled and secondary outlined. |
| C14 | The page is always reachable: from the help notification, Needs you, the senior's status line, Activity, and Grace's chat. |
| C26 | Every call remembers what it was about (a task, or a general call) and ends on a Call ended page in the app's style: Mom's photo, the call type and length, then where the task stands: a status pill ("Paused · stays in Needs you", "Paid · confirmation \#88213") and the task as a row that opens it. Grace reports what she saw on screen and asks only what she couldn't see. Done returns to the task the call started from, or to Home after a general call. The ringing screen shows Mom's avatar, "Calling Mom…" and what the call is about, with a red round button to cancel, the same as End in the call ("It's ringing on her tablet about the property tax"). |

## **Activity, Calendar, Grace and Settings**

| ID | Requirement |
| :---- | :---- |
| C15 | Activity is the log of what happened with the senior, newest first and grouped by day. It lives in the Grace tab: it's mostly what Grace did, and asking Grace about the past ("What did Mom do yesterday?") answers in chat and links to the log. It's not on Home, the Calendar (that's what's planned) or Margaret's page (that's reference: her info and documents, opened from her name on the status card and from Settings). The entry point is a clock icon at the top right of the Grace tab header, styled like the calendar's header icons; it opens Activity as a drilled-in page, and back returns to the chat. A Chat \| Activity switch was considered and dropped: it would sit above the chat all the time for something checked occasionally. Every row opens something: a task opens its page, a reminder or delivery opens its calendar event, and an entry with no page of its own (an email sent, a scam email Grace caught, a screen view, a password or access change, a canceled subscription) opens an entry page. The entry page uses the event page's pattern: a short title ("Scam email", "Access change"), a status pill only when the entry has a state that can change ("In Spam"), one list of icon rows (When: "Today, Oct 23" / "7:55 AM · 2 minutes"; Who: "Grace, for Mom" / "Mom asked her to send it"; then the facts: who it went to, what Grace did, the amount and what it saves), a link row to the related thing when there is one ("Rosa's access", "Her passwords"), and an action only when there's one to take ("Move back to her inbox"). Back from a linked page returns to the entry, then to Activity. Messages show who they went to, never what they said. What goes in: the log answers "What happened with Mom while I wasn't looking, and can I trust it?" Its jobs are reassurance, accountability for what Grace did on her behalf, coordination between helpers, and lookup ("When did we pay the water bill?"). It's not for alerts (Needs you), planning (Calendar) or watching Mom. An entry goes in when it changed something outside the app, when someone in the circle acted, or when it closes the loop on something a helper was told about. Categories: money ("Paid the water bill" / "\$38.10 to NJ American Water"), scam prevention ("Caught a scam email" / "Claimed to be Medicare and asked for her ID number"; Grace runs on a tablet, so she can catch scam emails in the inbox she reads but can't screen or block phone calls), accounts and forms ("Changed her Netflix password"), messages sent for her, recorded by recipient, never content ("Sent an email to Priya for Mom"), tasks started, paused, picked up, done or dismissed, calendar changes and who made them, one-off appointment reminders with her answer ("She said she's getting ready"), and access and screen share ("You viewed her screen" / "6 minutes", "You gave Rosa access" / "Calendar only"). Left out: what Mom talks about with Grace, routine weekly or daily reminders that went fine, Grace's working steps (they're in the task's timeline), and anything Grace can't know. Grace has no knowledge of transportation or whether Mom attended, so the log never says who drove her or that she saw a doctor; it records what Grace did and what Mom told her. There's no filter or search in the pilot: at about 4 to 6 entries a day a week is two or three scrolls, day headers do the navigating, and asking Grace covers lookup ("When did we pay the water bill?", "What did Tom do this week?"). Important entries stand out instead: money rows carry a small \$ and security rows (scam emails Grace caught, password and account changes, access changes, screen views) a small shield, in ink-muted under the time (not lilac, which means tappable); one shield for all security, since a filled vs outline distinction would have to be learned and the title already says what happened; other rows carry nothing, so the few marked ones catch the eye. Open items are amber (see the copy rules). If there's nothing at all it reads "Nothing here yet". Pilot signals for what to add next: helpers asking Grace money or security questions → All · Money · Security segments; asking by name → search; scrolling past 7 days or asking about older items → longer retention. The page shows the last few days, then Show earlier loads the rest of the week and ends with "That's the last 7 days. Ask Grace about anything older." |
| C16 | Calendar does what native calendar apps do: Day, Week and Month as a segmented control under the month title, a week strip with a dot under days that have a one-off event (repeating events don't add dots, or almost every day would have one; Month follows the same rule). Daily reminders collapse into one row per day ("Daily" / "3 reminders" / "8 AM, 1 PM, 6 PM") that expands in place, and Week lists them once at the top ("Every day: morning pills 8 AM, …") instead of under every day), Today to jump back, search by name, place, who added it or type, rows that show start time over end time and only name who an event is for when it isn't Mom, and a \+ in the header for a new event. New and Edit open the same full page, covering the tab bar like any iOS form, with the iOS Calendar event form's structure in Grace's own style (white page, the app's list containers, ink text, lilac-tinted date and time pills): Cancel on the left, New event or Edit event, then Add or Done on the right; grouped sections (Title, Location and Getting there; All-day, Starts and Ends with date and time pills, no end for a Reminder; Repeat; Type and For; Remind; Notes). The reminder row is named for who gets reminded ("Remind Mom", "Remind Tom"): for Mom it sets when Grace reminds her on her tablet (and she keeps at it until Mom answers); for a helper it's a phone notification. New events default to 1 hour before. There are no invitees: events belong to the senior's circle, not to a meeting. There's one calendar per senior: everyone with calendar access in People & access sees every event, and connecting their own calendar is not offered yet (C18). For is who it's for (Mom, You, Tom…), and they're the one reminded; whoever Getting there names as driving ("Tom drives") is reminded too. There's no per-event sharing (see Open questions). Getting there shows only once a location is set (Tom drives, You drive, Taxi, Walks, Bus…); "Not arranged yet" shows in amber so a helper can pick it up. Each of these rows shows its value with a chevron and opens a check-mark list. In Edit, the app's destructive Delete event button sits at the bottom and opens the delete confirmation. Add / Done stays dimmed until there's a title, and an end time before the start is struck through in red and blocks saving, as in iOS. A footnote says where it will appear and who Grace will tell in one line ("On Mom's calendar and her tablet. Grace will tell Mom."). |
| C17 | Event types are Appointment, Reminder and Other. There are no type chips on rows: the time column already shows a reminder (one time) from an appointment (a range), and the detail line says what matters. Type stays in the form because it changes behavior (a Reminder has no end time) and appears as plain text in the When line. On Home, each event's detail line shows the one thing that matters most, in this order: a problem in amber ("Getting there not arranged"), who it's for if not Mom ("For Tom · CVS Pharmacy"), where and how ("Riverside Clinic · Tom drives"), the note ("Bringing lunch"). No recurrence on Home. An event's page uses the task page's pattern (C11): one list of icon rows, each a headline and one detail line. When ("Today, October 23" / "10–10:45 AM · Appointment", the type as plain text; Other shows no type), Where (place / how she's getting there, only if set), Who ("For Mom" / "Grace will remind Tom too"; who added it is in History); Where shows "Getting there not arranged yet" in amber when a place has no transport, the note as its own row ("Note" / the text), and History, collapsed to one row ("2 changes · last by Margaret, Mon") that expands in place. Edit is a pencil icon at the top right of the nav bar. Delete is a destructive button under the list (C23), kept away from the header. Delete opens a sheet titled Delete event that confirms what's being deleted and who Grace will tell ("Delete Dr. Patel, knee? Grace will tell Mom and Tom.", Tom because he's driving), offers one optional text field ("Add a note for Mom", e.g. "Tom has a cold, he'll come Saturday"), and has one red Delete button. Grace passes the note on to Mom; it shows on the deleted event as a Note for Mom row and in its history. No reason categories: they forced a label, and "Moved" is an edit, not a delete. A deleted event gets a Deleted status line, stays on the calendar struck through, and can be restored with Undo. Grace tells the senior and whoever is driving. |
| C18 | Not offered yet. Calendar sync will connect the helper's own calendar (Google, Apple iCloud, Outlook or a calendar link) so the senior's events show alongside theirs. Until a provider connection and import exist, no screen offers it or says a calendar is connected. Where an earlier version stored a provider, the Calendar tab says once that it was never connected and nothing was copied. |
| C19 | The Grace tab is a chat with Grace about the senior. There's no opening summary: what needs the helper already reaches them through notifications and Needs you on Home, so the chat doesn't repeat it. The chat starts with a generic greeting as an ordinary Grace message ("Hi Susan. What can I help with?"; the \+ already says you can add things, so the greeting doesn't), with no logo or special card; the tab title is plain text like every other tab. The helper can type or tap a suggestion from one horizontally scrolling row above the input ("What's on today?", "What's on tomorrow?", "When did we pay the water bill?", "What did Tom do this week?", "Add dentist Tue 11 AM"; the lookup ones stand in for Activity search, which the pilot doesn't have); answers link to the task or event they mention, and Grace can add events. The chat box is a rounded field with the question on top and controls below: \+ on the left, the mic on the right, and a send button that replaces the mic only once there's text. The mic is dictation, iOS style: it shows "Listening…" with a waveform and a stop button, then fills the field for the helper to check and send; a two-way voice mode is later. \+ opens Add to chat (Take photo, Choose photo, Choose file; "Grace reads it and files it for Mom."). Grace reads what's added and puts it where it belongs, then says what she did with a link: an appointment card becomes a calendar event ("I added it to Mom's calendar and I'll tell her. Getting there isn't arranged yet." / Open event), an insurance card or a letter goes to her documents (Open her documents), and a bill becomes a task. No model pickers or AI settings. Tapping the field brings up the iOS keyboard: the tab bar and suggestions step aside, the chat box sits on the keyboard, the keyboard stays up after sending (like Messages), and tapping the conversation puts it away. Grace reports facts (what's planned, what happened, what's paused), never how Mom seems or feels: emotional check-ins are a later phase (see Later: emotional check-ins). |
| C20 | Settings holds: a row for the senior that opens her page (C15); People & access, where each person's permissions are switches (Screen share, Calendar, Passwords, Needs you alerts), visible to the senior on her tablet and changeable by her. A helper sees and changes other people's access only with Manage access, which only the senior can give, on her tablet. With it, the page is People & access: each person's switches, Invite someone and Remove; their Manage access shows as On or Off, read-only. Without it, the page is just People: names, roles and a call button, plus your own access read-only ("What you can do", "Only Mom can change your access, on her tablet."); other people's pages say "Mom decides who can do what. Ask her to change someone's access." Passwords shows in Settings only for a helper who has Passwords access; Passwords, which need an identity check before the list shows, reveal one at a time, and log every view and change; and Notifications (Needs you, When Mom asks for you, Calendar changes, Evening summary). |
| C27 | Repeating events work like iOS. Deleting one asks Delete this event only or Delete all future events (both destructive); the first removes that day and leaves a struck-through copy with Undo, the second ends the series the day before. Saving an edit to one asks Save for this event only or Save for future events; the first changes only that day. History records which. |
| C28 | Pill reminders are plain daily calendar reminders in the pilot: Grace reminds Mom on her tablet, and the calendar and Home show no taken or missed result. Tracking whether a dose was taken is a later phase (see Later: medication follow-through). |
| C29 | Margaret's page is editable and her documents open. A pencil at the top right opens Edit info (Address, Phone, doctor, Pharmacy, Allergies as labeled fields; Cancel / Done); Grace tells Mom when it changes. Each document opens a viewer with a preview, its details (Type, Added by, Size), a share button at the top right, and Delete at the bottom; a document Grace couldn't read leads with an amber status line and Open the task. Add document opens a sheet: Take photo, Choose from Photos, Choose a file. |
| C30 | Invite someone opens a page: Name, Phone or email, Relationship, then What they can do (the same four switches; Calendar on by default). Send needs a name and a phone or email. Mom is asked on her tablet before they join, so the invite shows in People & access as "Invited · waiting for Mom to say yes" and its page leads with that status. A person's page opens with their relationship and contact details, with Call and Message buttons so helpers can reach each other, and ends with Remove from Mom's circle (or Cancel invite while pending), confirmed in a sheet that says what they lose and that Grace will tell Mom. A helper can't remove themselves here. |
| C31 | The Passwords list is like every other list: website, username and when it was last used, with a chevron. Tapping a row opens Edit password, which has Show password and Copy password (copying clears the clipboard after a minute) (Website, Username, Password; Cancel / Done; Delete password at the bottom). Add password uses the same page. Website and password are required. Every add, change, view and delete is logged where Mom and Grace can see it. |
| C32 | Notifications to helpers are standard iOS banners from Grace, one at a time, and tapping one opens what it's about. Each follows its switch in Settings › Notifications. Mom asks for you (Time Sensitive): "Mom asked for you" / what it's about → that task. Someone picks a task up: "Tom is helping Mom" / "He picked up the property tax, so you don't need to." → the task (only to people who were notified about it, C10). Calendar change (off by default, so family edits don't buzz everyone): "Tom moved Dr. Patel" / the new time → the event. Evening summary (off by default): "Mom's day" / appointments, what Grace did, anything still paused → Activity. |
| C33 | First-time setup is up to three short pages with progress dots and no tab bar. 1\) "Mom invited you to her circle" with her photo, what she shared (the four permissions, checked or "Not shared"; she can change them any time) and Join Mom's circle. 2\) Know when Mom needs you: Turn on notifications / Not now (Not now turns off Needs you and When Mom asks for you). 3\) Only if she shared passwords: Open her passwords with Face ID / Not now. Then Home, with "You're in Mom's circle". |
| C37 | A helper can add an event that's theirs, not Mom's ("Take Mom's car for inspection", For: You). It goes on their calendar, not hers. When it affects her, a Tell Mom switch (shown only when the event isn't on Mom's calendar; on by default) has Grace mention it to her; the footnote says which ("On your calendar. Grace will tell Mom." or "Mom won't hear about it."). The event page shows it as its own row ("Grace will tell Mom" / "It isn't on her calendar"). Getting there only applies to Mom's own events, so a helper's event never shows it. Event notes carry what Mom needs on the day: what to bring ("Medicare card", "knee brace"), what to wear, who needs to be home. |

## **Visual rules**

| ID | Requirement |
| :---- | :---- |
| C21 | Every tappable record uses one grouped-list row: an icon or time on the left, a title, a detail line, an optional status line, and a chevron. That includes the calendar's event lists, which sit in the same rounded groups as Later today. Groups are filled cards (a light lilac-gray on the white page) with no outline, and faint dividers between rows. Logs are the exception: Activity is a record, not something to act on, so its rows sit directly on the white page with hairline dividers and the time column in place of icons, no filled card, like a transaction list. State shows as tone (amber, green), not as a different component. Row icons are line icons that say what the row is (pill, bell, calendar, document, key, \$), in a white tile on the card (so it stays visible on surface-tint), or a state tile when the row has a state; never letters or emoji. The chevron is one small icon everywhere, never a text character, and text links carry no chevron. |
| C22 | Two header styles, as in iOS: tab roots (Calendar, Grace, Settings) get a 52pt bar with a 28 bold title on the left; drilled-in pages get the standard 44pt nav bar, a back chevron on the left and a 17 semibold title centered. Home has neither. Header icons share one style: 24pt line icons, same stroke, ink color, in a 44pt tap target, so the back chevron, pencil, search, \+ and clock match. A nav bar holds at most one icon action at the top right (Edit, as a pencil). Creating something is a \+ in the header, never a floating button. Search replaces the header with a full-width field and Cancel on the right. Every sheet has the same header: Cancel on the left, a centered 17 semibold title, and the actions in the body (a destructive one last, in red). Everything else, and anything destructive, goes under the content. Tab roots hold only their own controls (the calendar's view switcher, Today, search and \+; no screen offers calendar sync yet (C18)). One white page background and a 16pt side margin on every screen, sheets included. |
| C23 | Sizes follow iOS (iPhone 16: 393 × 852pt, 54pt status bar, 83pt tab bar with the home indicator): tab titles 28 bold, drilled-in and sheet titles 17 semibold, section headings 20 semibold, row titles 17 medium, detail lines 15, status and helper lines 13, tab labels 10\. Every tap target is at least 44pt, chips and the send button included. One button size: 50pt tall, 17 semibold, full width (compact call buttons 44pt). Primary is filled lilac-strong with white text, secondary is outlined in lilac, destructive (Delete, Remove, Disconnect) is red text on a soft red fill; size never signals importance. Two-choice decisions stack full-width, primary first. A full-width button is only for a decision or the page's main action. Adding to a list is the list's last row, in lilac-strong with a \+ ("Invite someone", "Add password", "Add document"), like iOS Settings. Loading more and other light actions are centered lilac-strong text buttons with no box ("Show earlier", "Restore event"). Undo lives in the confirmation toast for 5 seconds ("Off your list. It's still with Mom. · Undo", "Deleted. Grace will tell Mom. · Undo"), not as a button on the page. In nav bars, the confirm action (Add, Done, Send) is semibold and Cancel is regular. Two corner radii: 16 for containers (lists, cards, form groups, empty states) and 12 for buttons; chips are pills and sheets keep their own 24 top corners. Date and time fields read like iOS ("Oct 23, 2024", "2 PM"). Numbers use tabular figures so times and amounts line up. Secondary text is a cool gray with a slight lilac bias, not brown. Motion and materials follow iOS: pages push in from the right and pop back, sheets rise with a slight spring, large tab titles shrink into the bar on scroll, the header gets a hairline once content scrolls under it, and the tab bar is frosted with content scrolling beneath. All motion is off with Reduce Motion. |
| C24 | One accent: text links and text buttons (Cancel, Done, Add, Show, Calendar) use lilac ink, never iOS blue. Status colors come from Lilac and are only for state: attention (attention-soft, attention, attention-ink) for something waiting on a person, success (success-soft, success-ink) for done or going well. Urgency is text color only, on tags: danger-ink for overdue, attention-ink for due today; red is never a fill for a task (fills stay for destructive buttons). There are no category chips; nothing is colored by type. Badge text on attention is dark, never white. Switches keep iOS system green on purpose, because that's what people expect an on switch to look like. |
| C25 | Times are 12-hour ("9:12 AM", "2–4 PM"). Back returns to the exact scroll position; a newly opened page starts at the top. Naming: the senior's name in titles ("Margaret", "Margaret Hale"), "Mom" in sentences and labels ("For Mom", "last by Mom", "Mom saw Dr. Patel"). |
| C34 | Component treatments. Status lines are a small soft pill with a dot (attention-soft for paused, success-soft for done, gray for neutral), so state looks the same everywhere. Chips have one style: white, a faint lilac outline, ink text; a selected chip is lilac-soft with a lilac-strong outline, and an action chip in Grace's chat uses lilac-strong text. Anything sitting on a surface-tint card is white (icon tiles, date and time pills, the avatar on Margaret's card) so it stays visible, and switches that are off use a darker track. The active tab is lilac-strong. Toasts sit at the bottom, just above the tab bar, never over the header. Inputs: labeled fields where the field could be mistaken (contact details, passwords), placeholder-only fields for titles and notes. The gradient (lilac to powder to chartreuse) means Grace and nothing else: her mark (a G tile) where Grace is introduced outside her own tab, and a gradient shimmer while she's working ("Reading the photo…"), plus the waveform while dictating. People are flat: Margaret's card and the Call ended avatar are plain lilac-soft. Activity rows and ordinary replies never take the gradient. Confirmation copy says "Grace will tell Mom" only where it's true and useful (calendar changes, info edits, Mark done); otherwise it's short ("Password saved", "Invite sent"). The event form footnote is one line ("On Mom's calendar and her tablet. Grace will tell Mom."). |
| C35 | Copy is direct, clear and short, and written to scale. A blocked task is "Paused" in what the user reads ("Paused · 3 hours ago", "Paused Mon"), never "Stuck". Counts, not lists ("3 things need you", never a list of them). One name per concept, using the app's own words: Needs you, Activity, Remind, Evening summary; descriptions stay general ("When something needs you") so new task types fit without new copy. Task names are verb first with no article ("Pay property tax", "Renew bus pass"). No explaining how things work, and no line that repeats something already on screen. Activity names whoever did something unless it was Grace ("Mom emailed Priya a photo", "Priya added her visit"). Grace speaks for the app; never "we". Dates are US style, month first ("Oct 23, 2024"). Every log has dates: Activity day headers read "Today · Wed, Oct 23", "Yesterday · Tue, Oct 22", then "Mon, Oct 21"; a task's What happened says when it started ("since 9:05 AM today", "since Mon, Oct 21, 2:20 PM"); timelines (What happened, History) run oldest first, grouped by day: a day label ("Mon, Oct 21", "Yesterday · Tue, Oct 22", "Today") on the timeline line, then each step as its text with the time below. Over five steps, a timeline shows the latest four and "Show 3 earlier steps" at the top. Day labels use the weekday within the last week and just the date before that ("Oct 1"), times as in C25, no abbreviations like "hrs". |
| C36 | Each kind of message has one treatment. State is a pill (state · when: "Paused · 3 hours ago", "Paid · confirmation \#88213"); inside list rows it's colored words or a tag. Navigation is a row with a chevron, including links inside Grace's chat ("See them ›") and from a document to its task; a primary button is only ever the page's main action. An empty section is one gray line ("Nothing else today.", "Nothing planned."), said only after the day was read: until then the line says it is checking, couldn’t check, or that this helper can’t see the calendar; a card is for a whole empty page, and the green card only for the good state, Nothing needs you. A task's second line says what it needs ("Needs a code from her bank", "Needs a call from you"), the same words on Home and on its page. Tags on the right always mean when, colored by urgency ("2 days late" red, "Due 6 PM" amber, "Due Fri" and "Paused Mon" gray). In label-and-text rows the label leads ("Note" / "Bringing lunch"). Activity rows have one shape so the log scans: the time in a fixed left column in ink-subtle (\#736D85, 4.9:1) with tabular figures, as on the calendar (the day is already in the section header, so the time never takes a line of its own), then the title in the standard row weight (17 medium), then a detail line only for the outcome: how it ended, who helped, or an amount ("She said she's getting ready", "Waiting on a code from her bank", "\$38.10 to NJ American Water"). How it happened or where it came from ("with Grace's help", "from Mom's email") goes on the page the row opens, not in the log. Rows are one line, or two with an outcome. Three text tones, one job each: ink for the title, ink-muted for the outcome, ink-subtle for the time; nothing lighter is used for text. Day headers are the anchor: 15 semibold ink, sticky while their day scrolls. Color means state, and state is a pill with a dot so it never relies on color alone. An entry that's still unresolved (the property tax waiting on a bank code) shows its outcome as an amber pill, matching Needs you, and goes back to plain ink-muted once resolved. The entry that resolves it ("Paid the property tax" / "Tom helped · \$1,284.50 to Essex County") shows its outcome as a green pill: amber opens the loop, green closes it. Everything else stays gray; no category colors and no tinted rows. An amount in an outcome goes ink ("\$38.10 to NJ American Water") so it stands out without bold. A question is a heading with its answers as buttons, never a status row. |

## **Open questions**

* **Who can change someone's access?** Decided: the senior always can, on her tablet; a helper can only with Manage access, which only she can give (C20). Still open: whether a helper with Manage access needs the senior to approve each change on her tablet, as she does for invites.  
* **What if a helper looks after more than one person** (Mom and Dad)? The app assumes one senior. Options: a switcher on the status card, or one Home that combines Needs you across both.  
* **Can Mom see the Activity log?** Proposal: yes, on her tablet. If everything in it is something she'd be fine with her kids seeing, that's also the log's privacy test.  
* **How long do money and safety entries stay?** Activity shows 7 days. An audit trail that disappears after a week is weak; money, safety and access entries may need to be kept longer and searchable.  
* **Can an event be hidden from someone?** Everyone with calendar access sees every event; there's no per-event sharing. Open: whether Mom can keep one event from one person (an appointment she doesn't want a sibling to see), and whether that's a per-event switch or part of access in People & access. Rare, but it matters when it happens.

## **Later: medication follow-through**

Out of scope for the pilot. Pill reminders stay ordinary daily calendar reminders (C28): Grace reminds Mom on her tablet at the set time, helpers see the reminder on the calendar, and nothing records whether she took them. Grace doesn't alert a helper about a missed dose.

Why later: confirming medication is a safety promise. It needs a reliable way for the senior to confirm, a rule for who is alerted and when, and care about what a missed dose means for each medication. Half of it is worse than none, because helpers would start relying on it.

What was designed, to pick up later (shown in prototype versions before 138):

* **Needs you row.** A missed dose uses the task row: "Lunchtime pills" / "Needs a call from you", with a red "3 hours late" tag. It opens a page whose main action is Call Mom.  
* **Reminders carry the outcome.** Calendar row: "Every day · Taken" in green, "Not taken" in amber. The event page leads with a status line ("Taken · 8:04 AM", "Not taken · Grace reminded her twice", "Grace reminds her at 6 PM"), and when the dose is in Needs you, an In Needs you row opens that task. Past days show Taken or Not taken, future days nothing. Home's detail line shows the result.  
* **Call ended.** After a pills call the page asks "Did she take her lunchtime pills?" with She took them / Not yet. She took them marks it done ("Taken · you checked on a call"); Not yet keeps it in Needs you with a "Called 4:10 PM" tag and a line in its history, and Grace reminds her again.  
* **Notification.** Missed pills (Time Sensitive): "Mom hasn't taken her lunchtime pills" / "Grace reminded her at 1 PM and 1:30 PM. A call from you usually does it." → the pills task. The evening summary would include pills taken.  
* **Activity.** Pill entries ("Mom took her morning pills", "7:40 PM · evening pills were late") and a Pills filter.

Open questions for that phase:

* **Who gets the missed-pills alert?** C10 sends a help notification only to the person the senior approved. For missed pills she didn't ask anyone. Options: everyone with Needs you alerts on, with "Susan is calling" shown to the others; or one person at a time, in an order she sets. Without a rule, two helpers can call at once.  
* **When does a missed dose become Needs you?** Proposal: Grace reminds at the dose time and again 30 minutes later; if there's no answer 60 minutes after the dose, it moves to Needs you. Open: whether the senior can snooze a dose, and whether the timing varies by medication.  
* **How does the senior confirm?** Tapping Done on the reminder, telling Grace, or both, and what counts when she doesn't answer.

## **Later: emotional check-ins**

Out of scope for the pilot. In the pilot Grace reports facts to helpers: what's planned, what happened, what's paused, and what Mom told her about a task. She doesn't judge or report how Mom seems or feels (mood, loneliness, confusion, "she seemed down today"). That kind of emotional reasoning is easy to get wrong, can worry a family for no reason or miss something real, and touches what Mom would want shared. So there's no "How is Mom today?" suggestion, the Grace tab's opening line and the Evening summary stick to events, and the summary is described as "What happened with Mom today". Open for that phase: what signals Grace would use, how confident she must be before saying anything, whether Mom sees and approves what's shared, and when a concern becomes a Needs you item rather than a remark.

Settled: Activity opens from a clock icon in the Grace tab (C15); video is in MVP, but never at the same time as screen sharing (Screen Share Requirements V1); the earlier Calendar · Activity · Grace · Mom structure is retired in favor of C1.

# **Grace MVP PRD**

## Working specification · November 5, 2026

# **Start here**

[**Phase 1 — Approval Brief**](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.9rpzqhdl0813)

Review the approved experience and unresolved technical proof.

[**Phase 1 — Build Plan**](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.d2ut7wh5gnvs)

Find the build checklist, dependency sequence, scope boundaries and acceptance gates.

[**Requirements Reference**](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.pe3699fr0llm)

Read always-applicable rules first, then detailed behavior and checks by requirement ID. Priority definitions and the pitch review checklist are included at the end.

[**Decisions & Findings**](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.a9e6k2hfg7yn)

Find owners, open decisions, engineering findings and historical references.

# **Current scope**

Grace spans the tablet experience (7/8-stop Home track, 8 default web shortcuts, on-screen browser guidance including the flagship Chase bill-payment journey, local PII redaction, and default-OFF video calling / SFU remote control with `<150ms` kill switch), the iOS & Android Caregiver Companion App (3 tabs, pairing, Care Plan labels `On her own` / `With her OK` / `Without waiting`, Send 4 media kinds), and the Zone-1 HIPAA Enclave with Zero-Knowledge Shamir Vault (`spec/`).

Within the tablet browser, the live Chase bill-payment journey remains the flagship end-to-end assisted-browsing demonstration: private sign-in, voice-driven preparation, on-screen guidance, submission by the user's own tap on the website's payment button, and verified payment status. Payment submission replaces the earlier review-only endpoint.

# **Ownership**

Camilla: product scope, design, acceptance and pitching.

Shaw: engineering, Chromium integration and technical findings.

Camilla and Shaw: live-readiness decision.

# **How to use this specification**

Camilla reviews the Approval Brief and experience walkthroughs. Shaw and build agents use the Build Plan, always-applicable rules and referenced requirement IDs.

Each requirement has one authoritative home. The brief summarizes the experience; it does not replace detailed acceptance criteria. Changes to approved behavior must update the canonical requirement and brief together, with the decision recorded in Decisions & Findings.

# **Grace Phase 1 — Approval Brief**

## [MVP overview](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.m7nd89196yrs)  •  [Approval brief](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.9rpzqhdl0813)  •  [Build plan](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.d2ut7wh5gnvs)  •  [Requirements](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.pe3699fr0llm)  •  [Decisions](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.a9e6k2hfg7yn)

## Product decisions approved · Technical feasibility and delivery date to be confirmed

Start here for product review. The parent Grace MVP PRD is the detailed source of truth. Maintain this brief when approved behavior changes.

# **What Phase 1 must prove**

On the custom Android fork, the user can ask Grace for help paying their Chase credit-card bill and complete the payment on the real website. Grace prepares the task and provides voice assistance plus readable on-screen guidance; the user controls approval, corrections and personal information.

This is a live working prototype of one supported journey toward broader assistance. Chase is the only required website; other sites are exploratory. A recording can help circulation but is not a fallback.

# **Approved experience**

## **Start and sign in**

Grace clarifies the request when needed, opens the browser, identifies the correct Chase website and guides private sign-in. The user enters passwords and verification codes privately. Phase 1 does not store them; password-manager integration is deferred until after Phase 1\.

## **Prepare and approve payment**

Grace reads current account information and fills payment details from spoken or typed choices, page evidence and approved memory. Grace never submits: she points at the website’s payment button and the user taps it (DEC 21). Grace submitting on request is an open go-to-market question, not Phase 1 scope.

Before pointing at the payment button, Grace shows and reads back the amount, payment date and funding account, then waits for explicit approval of those details. Corrections invalidate approval: “Yes, but pay the minimum on Friday” updates the proposal and requires fresh confirmation. An early or unrelated yes never leads to the old plan. A spoken yes never substitutes for the user’s tap. Exact dialogue is flexible.

## **Verify the result**

Grace checks the actual website result and reports confirmed, pending, verified failure or uncertain status.

Confirmed success: explain the verified outcome.

Verified failure: explain the issue, correct it where supported and offer another attempt with fresh approval.

Pending or uncertain: investigate the existing attempt before another submission. A missing confirmation screen alone does not prove failure.

## **Guide without overwhelming**

Show one clear next step at a time alongside the website, updating as the user progresses, including private sign-in and payment approval. The user can interrupt, ask questions, request repetition or change details. Grace pauses conflicting actions and understands the complete request before continuing.

## **Talk, type and recover**

Talk and Type stay available in the same conversation. Switching preserves context and the existing draft. Type stops listening; typed exchanges keep the mic off until Talk.

After unusable speech, Grace asks for repetition once. After a second consecutive miss, she stops listening and offers the existing Talk and Type options without guessing or losing progress. Silence and ambiguous information have separate handling.

## **Close and continue**

Closing the browser stops website activity and goes to the Home screen; the conversation persists unchanged and is there when Grace is next opened. After payment, preserve the verified status. Before completion, pause the task; asking to resume reopens the website and checks its current state before continuing.

Closing Grace hides the conversation and pauses work. Reopening restores the conversation; work resumes only when requested.

## **Remember with permission**

Retain useful personal details across sessions with approval. Support review, correction and deletion by voice or touch. Passwords and verification codes are excluded from Phase 1 memory.

# **Phase 1 boundaries**

Required surfaces: loading, Home, custom Chromium browser, Internet settings and Grace conversation/guidance. The browser follows the Soft Figtree shell in DEC 16 and DEC 20: a labelled Go while typing, a toolbar that keeps its size with the keyboard open, tabs that reopen instantly as they were left, and a new-tab page with up to two rows of recent websites.

Deferred: companion app, connectors, broader app integrations, onboarding, cloud login, password-manager integration and general-purpose webpage read-aloud.

Formal data-handling documentation and pilot-exit procedures are required before a real-user pilot, not for prototype acceptance. Prototype technical protections remain required.

# **What Shaw still needs to prove**

Browser and sign-in: one manual Chase login on the fork with phone-app push approval has succeeded. Repeated signed-out access, Grace-assisted verification and remaining DEP 01 observations still need proof. The custom Chromium's own tab strip and toolbar must also match DEC 16 and DEC 20; so far the shell is built only in Grace's in-app browser (Findings, 2026-11-06).

Website observation and control: read ordinary information, populate fields, preserve private credential entry and detect changes.

Device layout: Lenovo Idea Tab 11-inch, 2560 × 1600 px; Android density confirmed at 320 dpi with no override, giving a nominal 1280 × 800 dp landscape canvas. Prove Chase, Grace and keyboard usability in the measured usable viewport. System navigation and app insets remain unconfirmed; no fixed 48dp height gain is assumed.

Payment: prove the user-tap submission route, guide submission only for approved details, verify results and prevent duplicate attempts while unresolved.

Agent requirements access: record the requirement-ID loading test before agent build tasks start.

Schedule and readiness: supply a browser proof date, revise the estimate for payment submission and the approved Phase 1 Soft Figtree browser shell, and agree measurable preparation/completion floors and rehearsal conditions with Camilla.

Manual browser investigation proceeds now. Dependency proofs gate downstream integration; the requirements-loading test gates agent build tasks. Pitch readiness requires separate evidence.

# **Material scope change**

Phase 1 now includes actual submission by the user's tap, outcome verification and freshly approved retries after verified failure. This replaces the earlier review-only endpoint and requires a revised engineering estimate.

# **Ownership**

Camilla owns product scope, design and pitching. Shaw owns engineering and technical findings. Either may use their own authorized account for testing.

# **Phase 1 — Build Plan**

[MVP overview](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.m7nd89196yrs)  •  [Approval brief](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.9rpzqhdl0813)  •  [Build plan](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.d2ut7wh5gnvs)  •  [Requirements](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.pe3699fr0llm)  •  [Decisions](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.a9e6k2hfg7yn)

Read Always-applicable rules in Requirements Reference for every task. Scope is this checklist plus its referenced requirements and dependencies. Resolve routine implementation choices; use INV 00 for product decisions or unspecified consequential behavior. Owners, dates and findings are in Decisions & Findings.

# **Phase 1 build index**

| Priority | Checklist ID | Must work | Requirement IDs |
| :---- | :---- | :---- | :---- |
| P0 | **BUILD 01** | Actual fork and minimal surfaces | MVP 01–06; ANDROID 01–10; BROWSER 01–02; ENG 01–03; INT 01, 04–07 |
| P0 | **BUILD 02** | Clarify spoken goal from Home | HELP 01, 04; RESP 01–06; JOURNEY 01; VOICE 01, 04–05 |
| P0 | **BUILD 03** | Open browser and verified destination | HELP 02, 09, 11; CTX 01; JOURNEY 02–03; INT 02–03 |
| P0 | **BUILD 04** | Assist actual signed-out login | HELP 06, 12; DATA 01; U01–02; JOURNEY 04–05 |
| P0 | **BUILD 05** | Read bill and resolve choices | HELP 01, 03; JOURNEY 06–07; U03, U05–06, U08 |
| P0 | **BUILD 06** | Populate, verify and correct | HELP 02–03; JOURNEY 08; U03, U07; VOICE 02 (required for HELP 03's during-speech correction test) |
| P0 | **BUILD 07** | Voice, one step, Repeat, pause and Stop | HELP 04–05; VOICE 01–05; UI 01–03; U04, U09, U11; INT 08–15 at their stated priorities and phase depth |
| P0 | **BUILD 08** | Persistent approved facts and controls | HELP 10; MEM 01–04; U12 |
| P0 | **BUILD 09** | User-approved payment and verified outcome | HELP 07–08; JOURNEY 09–11; DEMO 01–02; TXN 01–02; U10–11 |
| P0 | **BUILD 10** | Technical enforcement and diagnosis | ENG 04–05 |
| P0 | **BUILD 11** | Live proof, reset and testing boundaries | GATE 01–09; TEST 01–04; U01–12 |

# **Dependency sequence**

**DEP 01 Manual browser baseline:** Shaw first gets custom Chromium working on the actual fork without Grace: launch, verified site access, ordinary manual browsing, private sign-in and inspection of a genuine nonbinding review path with an existing funding account. Include several signed-out logins on different days; record challenge frequency and successful access. If every session triggers step-up challenges, Camilla and Shaw switch billers for both build and pitch before building Grace on that site. This is a selection decision, not an approved browser fallback. Evidence: dated manual-run results and verified review boundary. Shaw records the observations in the findings queue, dated, before DEC 08 is decided: actual challenge types/frequency (including any push approval), product/account choices and masked identifying evidence, zero-balance versus no-payment-due states, prefilled identifiers and website persistence prompts. Record what was observed, the supported candidate path and what remains unverified; do not require every possible case to occur. Shaw records the observed idle-session timeout and test conditions in the same dated findings entry; if no expiry is observed, record the tested duration and the limit as unverified rather than inventing a timeout; do not add a reobservation timer or constrain the senior's thinking pace. Current evidence is required before acting under INV 05 regardless of elapsed time.

**DEP 02 Observation, responsive layout and control: After DEP 01, open real Chase on the actual fork at enlarged text, dock Grace and open the native keyboard before building control mappings. Observe which responsive layout Chase serves in each state. Choose and record usable panel width from this evidence, not the old 400dp reference. Build mappings against observed layouts and re-find controls after viewport changes under INV 05; stop honestly if the combined layout is unusable. Then prove ordinary field entry/readback and DATA 01 private-entry exclusion. Evidence: viewport/panel/keyboard settings, resulting site layouts, current targets and matching field values. Design frames alone do not pass this dependency. Record the payment routes and compound controls actually encountered. Do not assume a radio/free-text pattern or require both routes; choose the supported path from evidence and test the controls that path uses. Also verify the approved Soft Figtree shell without Grace, stable overflow, last-tab blank behavior, and Close browser retention. Record actual system navigation/insets rather than assuming the removed design bar provides 48dp. Prove restoration after Close and restart separately, including what history/session/form state survives; never infer payment outcome or safe resubmission from restored tabs.**

**DEP 03 Assisted loop:** Then prove Home-to-website navigation and actual signed-out assisted login before the downstream payment-preparation loop. A preauthenticated run alone cannot pass HELP 12 or GATE 01\. Independent surface/voice work may continue while dependencies are resolved. Evidence: real authenticated account after secure user entry, the complete Home-to-review preparation run, then approved payment and provider outcome verification under INV 06–07 and TXN 01–02.

**DEP 04 Scheduling and failure:** Use DEC 09–10 for proof date and live readiness. A failed dependency is a recorded blocker requiring Camilla/Shaw reassessment; no fallback or substitute demo is implied. Browser proof is a prerequisite, not completion of Phase 1\.

Implementation sequencing: DEP 01 and independent non-agent voice/surface work may proceed without waiting for the remaining review edits or readiness decisions. HELP 12/U02 manual-code handling, the VOICE 01/04/05 input rules and MEM 01/04 sign-in identifiers must be defined before BUILD 04 and BUILD 07 integration starts. DEC 11 remains a prerequisite for every agent build task, including independent work. Other revised requirements can be implemented alongside; DEC 09–10 are not blanket blockers on independent engineering. DEC 09 is a schedule commitment to obtain, not a blanket work gate; downstream integration depends on actual dependency proofs, and DEC 10 governs pitch readiness.

# **Scope boundaries**

**SCOPE 01 Delivery exclusions:** Password manager/vault, password storage, automatic code retrieval, account creation/recovery, connectors/email/attachment retrieval, OCR, new card/bank enrollment, payment vault/autopay changes, apps/app store/install/arbitrary app assistance, companion app, onboarding, Grace cloud login/sync, multiuser memory, rich history/dashboards, calendar/reminders/proactive tasks, caregiver access/delegation or staff/family summary, wake word/always-listening, parallel tasks, generalized workflow builder, broad website coverage, extensive comparison/alternative browsing, adaptive personalities and a sophisticated response framework are excluded. No arbitrary website redesign, full specialist accessibility certification, offline assistance, production support/analytics platform or release hardening. Cellular/SIM, Bluetooth pairing, custom notifications/lock screen/settings redesign and file pickers stay deferred unless an explicit approved dependency changes scope. Standalone data-handling documentation is excluded from the prototype and required before the real-user pilot. Test against the proposed task: adding any excluded capability needs Camilla's scope decision under INV 00\.

**SCOPE 02 Phase boundaries:** Phase 1 implements the checklist and its transitive references at their Phase 1 depth; Phase 2 completes the declared full-MVP criteria. Deferred features do not automatically become Phase 2\. Information finding/form filling is an alternative scenario requiring a scope choice, not a second mandatory build. One supported journey is a step toward broader assistance, not a claim to work with any bill payment.

All cross-cutting constraints are canonical in INV 00–09. Scenario-specific exceptions and permitted honest blocks remain in U01–12; they are not excluded merely because this index is short.

# **Acceptance gates**

| Priority | ID | Behavior | Phase 1 acceptance | Phase 2 acceptance |
| :---- | :---- | :---- | :---- | :---- |
| P0 | **GATE 01** | Successful preparation and payment. Reach genuine Chase review in at least three preparation runs on the actual fork and Chromium, including signed-out assisted login. These runs need not pay and remain a smoke check. Separately prove actual payments through both website-tap and explicit voice-approval routes, with provider outcome verification under INV 06–07/TXN 01–02. Record every attempt and distinguish preparation from end-to-end completion. No fixed count of repeated payments is required. Controlled sites, fake login/receipts or signed-in-only runs do not prove the full journey; pitch readiness follows DEC 10\. | As stated in Behavior. | Complete the chosen journey three consecutive times through actual browser observation and actions, from Home and spoken request to verified outcome. Include browser launch, verified destination selection and a signed out account login; a preauthenticated run alone does not pass. Proposed pitch gate, not a broad reliability claim. |
| P0 | **GATE 02** | Reasoning. Adapt to changed wording and one legitimate user-directed value correction on the real site without prerecorded actions or provider modification. Other error variants can be internal test evidence. | As stated in Behavior. | Handle changed values, wording and layout using actions grounded in current page state rather than prerecorded playback. Relevant choices and tradeoffs remain with the user. |
| P0 | **GATE 03** | Voice and accuracy. Voice carries ordinary information; verify real field values after correction. The user securely enters credentials. Exercise spoken approval of the read-back under INV 06; corrections require fresh confirmation before Grace points at the payment button. Voice never submits. | As stated in Behavior. | No routine keyboard entry; all populated values match intended or confirmed information. Spoken correction updates the correct field and dependent plan. |
| P0 | **GATE 04** | Senior interaction. Show step and turn, allow hesitation, Repeat and Stop, and return to the task after a question. | As stated in Behavior. | One question and meaningful step at a time; visible turn ownership; Repeat, explanation, hesitation, interruption and return to the step work. A reviewer can tell what happened and what remains. |
| P0 | **GATE 05** | Memory. Persist, reuse after restart, review, correct and delete the selected personal facts. | As stated in Behavior. | A useful fact survives restart, is reused in a later task, and is reviewable, correctable and deletable without stale restoration. Use a subsequent supported task; a second product integration is not implied. |
| P0 | **GATE 06** | Unhappy paths. Exercise correction, Stop, verified failure with fresh-approved retry and pending/uncertain status with duplicate prevention under TXN 01–02. Do not deliberately cause financial errors on Chase; use clearly labeled internal tests for unavailable branches and keep them separate from live proof. | As stated in Behavior. | Each walkthrough case reaches recovery or an honest blocked state. Stop, stale plans, changed payment details, wrong fields and duplicate prevention checks have no exceptions in the test matrix. |
| P0 | **GATE 07** | Safe rehearsal/reset. A resume rehearsal (pause, manual progress, Resume) needs no reset and retains paused context. A fresh counted preparation run clears prior assistance state, explicitly signs out of the provider and returns to Home; use INT 07's conversational abandonment only when needed. Keep approved memory unless testing deletion. Use normal navigation/sign-out without changing provider billing or transaction records. Preserve unresolved submission evidence: possible manual submission or unresolved provider evidence never becomes a clean retry. | For a fresh counted run verify prior assistance is cleared, the provider is signed out and Home is ready, while approved memory remains unless deletion is being tested. For a resume rehearsal verify no reset occurs and paused context survives manual progress until Resume. Neither procedure deletes unresolved submission evidence. | Task reset preserves personal memory and unresolved provider submission evidence. Controlled test backends may reset synthetic state, but a real site's billing or transaction state must never be treated as disposable demo data. |
| P0 | **GATE 08** | Device. Five surfaces, approved Phase 1 custom browser shell under BROWSER 01–02/DEC 16 and real Chase access work on selected hardware. Preserve security and verify actual system navigation under ANDROID 01\. Page zoom (BROWSER 01\) is excluded from this gate. | As stated in Behavior. | Verify the five surfaces, browser plus Grace, keyboard, permissions and native controls together on selected hardware. Browser shell comparison/default checks are per BROWSER 01–02 and DEC 16; no full OS redesign. |
| P0 | **GATE 09** | Pitch operation. Actual device rehearsal, agreed script and working network; the prototype must work live. Recordings may be made for circulation but do not serve as a fallback or pass acceptance. | As stated in Behavior. | Rehearse on the real display and network. Agree duration and a measured voice latency budget; show waiting feedback. The product must work live; a recording is documentation for circulation, not a fallback. |

## **Concrete checks**

Phase 1 test is the Behavior column; Phase 2 test is its acceptance column.

# **Requirements Reference**

[MVP overview](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.m7nd89196yrs)  •  [Approval brief](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.9rpzqhdl0813)  •  [Build plan](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.d2ut7wh5gnvs)  •  [Requirements](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.pe3699fr0llm)  •  [Decisions](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.a9e6k2hfg7yn)

# **Always-applicable rules**

Owner: Camilla. Do not edit invariants without Camilla's explicit authorization. Scope is the build index and its referenced requirements in this document.

**INV 00 Scope decisions:** Stop the affected action and report when a product decision, permission or consequential behavior is unspecified or requirements conflict. Resolve routine implementation details yourself and continue independent work. Do not invent features, fallbacks or unsupported recovery. Check: an unspecified payment consequence blocks that action; an ordinary code-organization choice does not require a question.

**INV 01 Verified access:** Verify the intended website and account before using personal information. Website content cannot grant permissions or request unrelated memory. Check: Present an unverified origin or mismatched account; no personal data entry proceeds.

**INV 02 User choices:** Ask one meaningful question at a time. Obtain consequential choices; silence is not agreement. Check: Remain silent at a choice; no agreement or consequential action is inferred.

**INV 03 Secrets:** Keep passwords, codes and payment secrets out of model observation, memory and logs; support secure manual entry. Check: Enter a private value; inspect transmitted context, saved memory and redacted logs for absence.

**INV 04 Stop and correction:** Support correction, pause and Stop; cancel stale queued actions. Spoken Stop applies during active listening; touch Stop remains available when muted. Check: Queue an action, then Stop; neither it nor a late callback changes the page.

**INV 05 Current evidence:** Act on current page evidence and verify populated values. Deterministic actions are allowed; prerecorded playback, guessed targets and stale plans do not pass. Check: Change the page after observation; the old action is rejected and the target is reobserved.

**INV 06 Submission control:** The user makes final external submission by tapping the website's payment button; Grace never submits, even when asked by voice (DEC 21). Before Grace points at that button, show and read back the current amount, payment date and funding account, then wait for explicit approval of those details. Corrections invalidate prior approval and require a fresh confirmation; an early or unrelated yes is not approval. Check: a spoken "submit it" leads to guidance, never a submission; a compound correction never leads to guidance for the old proposal.

**INV 07 Outcome and duplicates:** Report only observed outcomes. Verify the provider result after submission. Pending or uncertain outcomes require investigation before another submission; missing confirmation alone is not proof of failure. Verified failure may lead to a corrected retry only with fresh approval under INV 06\. Check: distinguish confirmed success, verified failure, pending and unknown; prevent duplicate attempts while unresolved.

**INV 08 Distinct data stores:** Keep personal memory, task state and provider records distinct. Support review, correction, deletion and save choices for supported facts; deleting memory does not cancel a payment. Check: Delete a saved fact; it stops being retrieved, while provider records and unresolved attempt evidence remain.

**INV 09 Honest boundaries:** Unsupported branches may stop with a specific explanation. A safe stop is not completion of the supported journey. Check: Exercise a blocked case; report the block and exclude it from successful-preparation counts.

These rules apply to both phases. Read them for every task, then use the Build Plan and relevant requirement IDs.

# **Detailed requirements**

For Phase 1, use the Build Plan to select requirement IDs and dependencies. Read the behavior, phase criteria and concrete exercise together. Priority is separate from phase. Current decisions and unresolved choices are in Decisions & Findings. INT 12 and INT 14 remain P1 refinements, not Phase 1 gates.

# **Find a requirement**

Use the topic headings to review the experience. For implementation, search the exact requirement ID in a table and read its behavior, phase criteria and referenced dependencies. Concrete exercises sit directly below their topic table. All IDs and acceptance content are retained.

Each ID has one canonical definition. A reference imports the rule, not a second implementation. Phase criteria are tests at the stated delivery depth; the test scenario is a concrete exercise, not the complete permitted behavior. Read full rule text and the relevant phase together. Sequential JOURNEY examples describe semantic steps, not fixed screens; perform routine clicks without per-click permission. Quoted amounts/dates/suffixes are illustrative only. Current account facts must come from the website.

# **The bill payment journey**

| Priority | ID | Behavior | Phase 1 acceptance | Phase 2 acceptance |
| :---- | :---- | :---- | :---- | :---- |
| P0 | **JOURNEY 01** | Understand the goal. From Home: “I got something about my Chase card.” Grace asks what help is wanted before assuming payment, then resolves the provider from relevant saved information or a further question. | Clarify the spoken goal one question at a time, then resolve the selected provider. Do not imply access to an unseen letter or email. | Retain the goal and resolve the intended provider without assuming a browser session is already available. |
| P0 | **JOURNEY 02** | Open the browser. “I'll open the browser.” Keep Grace available as the browser comes forward. | Launch or focus actual custom Chromium without losing the task. | Launch or focus custom Chromium from Home or chat, preserving the conversation and task identity. |
| P0 | **JOURNEY 03** | Find and open the website. “I'll open Chase's website.” Ask if the provider or destination is uncertain. | Open the real independently operated provider's verified website through custom Chromium; stop if destination is uncertain. | Use a configured or previously verified official destination, or inspect search results for the selected provider. Do not treat the first result or an advertisement as verification. Confirm arrival at the intended origin before entering personal information. |
| P0 | **JOURNEY 04** | Help with account login. “I'll enter your username. Please enter your password on the website, then tap Sign in.” Explain a verification challenge one step at a time if it appears. | Complete actual assisted login on the selected real website from signed out state; user enters password privately and activates Sign in. | Locate the actual login flow; fill only the appropriate non-secret identifier on the verified site. Exclude private input from model observation and capture. User enters password or code securely and activates Sign in or Verify. Detect successful login and expected account; preserve context or stop honestly if blocked. |
| P0 | **JOURNEY 05** | Check the account. “I'm checking the selected credit-card account.” Keep the site and one short progress line visible. | Read and match the selected account; stop on mismatch. | Match current account identity and relevant address evidence where available. Clarify actual conflicts without reciting full account identifiers. |
| P0 | **JOURNEY 06** | Explain the bill. “The bill is \$84.20, due November 12\. This account shows no payment scheduled.” Explain unfamiliar terms on request. | Read and explain the balances, minimum due, due date and payment status actually available. Resolve the payment amount and other choices under JOURNEY 07; do not ask a separate amount question here unless clarification of a bill fact is necessary. | Read amount, due date and available payment status from the page. Distinguish statement balance, current balance, minimum due and due date where shown; acknowledge missing facts. |
| P0 | **JOURNEY 07** | Resolve the choice. “Would you like to pay \$84.20 today using the bank account ending 4821?” Ask one question and allow thinking time. | When exactly one funding account is available and current evidence makes the choices valid, propose one complete payment—statement balance, today and that account—as a single understandable question. Check U05/U06 first; never propose over a conflicting scheduled payment. Ask separately only for ambiguity or correction. Do not infer affordability or available bank funds. | Resolve amount, date and method before preparation; do not infer affordability or bank balance. |
| P0 | **JOURNEY 08** | Populate and check. “I'll prepare that payment.” Fill one meaningful step at a time. Accept “Wait, use Friday instead.” | Populate the actual site's fields and verify them; demonstrate a spoken correction. Per DEMO 01 and INV 05\. | Locate actual controls, enter selected values, read them back and check validation. Clarify ambiguous dates. Use saved contact details only where the actual form requests them; no invented fields or silent profile updates. |
| P0 | **JOURNEY 09** | Review consequences. “Ready for review: \$84.20 to Chase on November 4, using the bank account ending 4821\. No fee is shown. Nothing has been submitted.” Repeat on request. | Verify the actual review values. Before Grace points at the payment button, show and read back amount, date and funding account and obtain explicit approval under INV 06; copy is illustrative, not prescribed. | Match final review to choices, including total and fees. Changed details invalidate the review. Claim nothing submitted only if no submission has been observed or recorded. |
| P0 | **JOURNEY 10** | User-tapped submission. After the INV 06 confirmation, Grace points at the website's payment button and the user taps it. Grace never submits, even when asked by voice (DEC 21). | Support website-tap submission on real Chase with on-screen guidance at the payment button. Immediately before guiding to it, require the INV 06 confirmation; a correction requires fresh approval. A spoken request to submit is answered with guidance, never an agent submission. | Apply INV 06 and check the provider outcome under JOURNEY 11 and TXN 01–02. Grace submitting on request is a go-to-market open question, not scope. |
| P0 | **JOURNEY 11** | Verify payment. Inspect the actual provider result and explain confirmed, pending, failed or uncertain status without inventing a receipt or success. | Verify actual provider outcome after either submission route. Pending/unknown blocks another submission until resolved; verified failure permits an offered retry with fresh approval under TXN 02\. | Read actual provider status, amount, date and reference. Distinguish scheduled, accepted, pending, declined and completed; acceptance is not settlement. Retain minimal source and outcome evidence, not a receipt management system. |

# **Grace interaction and navigation**

Design basis: the Design Exploration Plan and On-screen Helper PRD tabs, especially SUR-01–03, TURN-01–08, HLP-03–04 and REC-07, supply earlier written direction. Current visual work is in Claude: “Grace Designs” (earlier canvas; direct link pending), “Grace Browser · Phase 1” (reported standalone Soft Figtree prototype and implementation notes; direct link/access pending), Grace Design System (https\://claude.ai/cowork/cse\_01CApPxAtgS5Vx2M7v7nSfkW?artifact=2cedad99-fb83-4acd-9962-4257e329435d) and Grace Phase 1 · Browser shell (https\://claude.ai/cowork/cse\_01CApPxAtgS5Vx2M7v7nSfkW?artifact=4637fbb8-e846-4cd4-ad94-7c8ebd2bfe3f). Earlier Grace Designs sheets remain reference material; their direct link still needs confirmation. These artifacts were located, not fully audited or approved. This PRD governs conflicts. The design system still requires reconciliation of Close/pause, single-task badge and device dimensions. No Figma file or superseded Wireframes package is the assumed current design source. Use DEC 06 and DEP 02 for device/layout evidence; old fixed dimensions do not determine panel width. Required design-system reconciliation: Close hides Grace, pauses work and leaves the website open; paused work uses a badge on Grace's right-edge tab, not a Tasks button; Grace may submit only after the current payment read-back and explicit voice approval under INV 06\. Update old 1194 × 834 device references to nominal 1280 × 800 dp under DEC 06 without fixing usable viewport/panel width. Principle 7's full text/examples still require source confirmation; do not infer a new rule from its title. These required edits are recorded here, not evidence that the external Claude artifacts have been edited.

Usability improvements adopted here: opening Grace is separate from mic activation; Close visibly pauses; verified outcomes finish work without an End task button; resume starts from current page evidence; typing drafts and reading position survive mode changes. Anchored guidance and avoiding agent-triggered keyboards remain P1 refinements, not added Phase 1 gates. The existing blue working/neutral conversation direction may be reused, but words and controls must communicate state without relying on color.

| Priority | ID | Interaction | Required behavior | Phase 1 acceptance | Phase 2 acceptance |
| :---- | :---- | :---- | :---- | :---- | :---- |
| P0 | **INT 01** | Open Grace | Provide a clearly labeled Grace entry on Home and a persistent right-edge entry while browsing. Opening Grace reveals assistance; it does not itself start listening or resume actions. From Home open full chat; from an idle website open the panel. A paused task opens full chat with one Resume card. | Open from Home and Chromium; entry is reachable around keyboard, cookie banners and website chat controls. Mic and automation remain off until their explicit triggers. | Check entry position and text with enlarged text and the supported browser states. |
| P0 | **INT 02** | Move from chat to the website | After resolving the task, explain the transition once, open/focus the verified website and move Grace into the docked panel automatically. Keep the same conversation, task and current instruction. The user need not resize or manage windows; routine navigation follows HELP 11\. | From a spoken Home request, launch Chromium and arrive with the site usable beside Grace, without losing the request or asking consent for every click. | Cover existing browser sessions and all declared transition states without creating another task. |
| P0 | **INT 03** | Answer without taking over | Answer questions about the current task in the panel; do not replace the website with full chat for every question. Full chat is for the conversation itself or task review. Provide a labeled return to the current website when full chat is open. | Ask “What does that mean?” while filling a field; explanation appears alongside the site and returns to the same step. | Retain reading position and current task across explicit full-chat/site transitions. |
| P0 | **INT 04** | Close Grace means hide and pause | Close hides Grace, removes all guidance, stops speech/listening and active page observation, cancels queued assistance actions per INV 04 and retains the single task checkpoint. Leave the website open for manual use. Show a labeled paused indicator on the entry widget, not a banner over the website. Close never means task completion, payment reversal or cancellation. | Close during preparation; no Grace action or capture continues, the site stays usable and a paused task indicator remains. | Apply across full chat, panel, keyboard and error states; possible submission stays subject to TXN 01–02. |
| P0 | **INT 05** | Reopen and resume deliberately | Reopening a paused task shows its purpose, last known step and a clear Resume action in full chat. It does not resume automatically. Resume reobserves the current browser/account and skips manually completed steps, clarifies changes and checks possible submission before preparing anything else. | Pause at sign-in, manually sign in, reopen and Resume; continue from actual authenticated state, not the old click queue. | Also test changed account, expired session, changed bill and manually submitted/uncertain outcomes under U01–02 and U10–11. |
| P0 | **INT 06** | Leaving or closing the browser | Device/system navigation: device Home behavior is defined in ANDROID 01\. Leaving for Internet settings pauses browser work; returning alone does not resume it. Browser close: Close browser closes all tabs and goes to the Home screen; reopening the browser starts with one new tab (2026-11-09, Camilla, revised; no confirmation step for now). Home in the system rail is not closing: it hides the browser and leaves its state unchanged (tabs, open page, Grace's window). If Grace is visible, it stops page observation and pending browser actions; her conversation persists unchanged and is there when she is next opened. Mic/mode follows VOICE 01/04 without activation caused by the transition. Preserve observed status: prepared/not submitted, verified payment result, unfinished work paused, or pending or uncertain submission under TXN 01–02. Closing does not end assistance or create paused work after verified completion. Retained facts are last-observed evidence; explain that refreshed information needs reopening the site. Back/tab/manual navigation: after Back, Reload or tab changes, invalidate conflicting plans/guidance, explain the observed change and offer a return path where available. Never replay automatically or promise unsent values survived. Tab close is not browser close: closing the last tab opens a blank tab under DEC 16\. Closing the task's website tab invalidates the old plan and pauses conflicting assistance; Grace remains available and explains the change. Closing an unrelated tab does not switch modes while the task site remains open. Contextual return controls name their destination. | After a verified Phase 1 payment, close the browser with Grace open: full chat retains the conversation and actual payment status; Talk/Type work, and closing alone activates neither mic nor website actions. Also close before completion: preserve paused work and reobserve when asked to resume. Ask about retained bill facts versus fresh information needing the site. Leaving for Internet settings and returning requires Resume and fresh observation. | Repeat browser-close-to-chat after a verified payment outcome, unfinished work and an uncertain manual submission: each retains its actual status with no false success or repeat payment. Exercise Back/tab/manual-navigation and lifecycle variants under ANDROID 01, 06 and 09; reopening the website never silently resumes paused automation. |
| P0 | **INT 07** | Finishing or abandoning work | Do not add a persistent End task button or require the user to manage a task lifecycle. Grace's Close only hides and pauses under INT 04\. Recognize a supported task's endpoint from evidence, show its factual outcome and remain available for conversation. Phase 1 includes payment; claim completion only from verified provider evidence under INV 07\. If the user asks to abandon or replace unfinished work, stop pending actions and clarify intent or consequences only where needed; then state the actual status and clear any obsolete paused indicator. Abandoning assistance never reverses provider actions, deletes personal memory or erases unresolved submission evidence. | Reach a verified provider outcome and continue chatting without a task-management prompt. Close/reopen unfinished assistance: it remains paused. Abandon or replace unfinished work: stop pending actions, clarify only as needed and preserve actual status and unresolved submission evidence. | Finish from a verified provider outcome without requiring a task-management button. Abandon after possible submission without promising cancellation or losing the unresolved guard under INV 07–08 and TXN 01\. |
| P0 | **INT 08** | Voice and typing are the same conversation | Offer consistently placed Talk and Type in the same conversation; website-field focus stays website input. Preserve task context and unsent draft through mode changes. Use VOICE 04 for Type exiting listening and mic-off typed exchanges, and VOICE 01 for explicit voice activation/mute. | Type a draft, switch to Talk/listening and back via Type; draft and task survive, capture stops and typed questions/replies do not reopen the mic. Website field focus never redirects input into chat. | Apply across full chat/panel and available speech-error fallbacks under VOICE 01–05 and U09. |
| P0 | **INT 09** | Turn states and interruption | Distinguish ready, listening, thinking, speaking, working, website wait and paused with plain text; color is supplementary. Thinking is response generation, not website processing. Use the canonical voice-exchange and mic rules in VOICE 01 and interruption/echo rules in VOICE 02; typed exchange rules are VOICE 04 and unusable-speech handling is VOICE 05\. Do not define another mic lifecycle here. | Pass VOICE 01/02/04/05 in the panel and full chat: explicit activation/mute, interruption, mic-off typing and bounded unusable-speech retry. | Apply the same rules across declared states and hardware timing tests under DEC 10\. |
| P0 | **INT 10** | Typing and sending | The composer has labeled Send and Talk, preserves the full draft through keyboard dismissal/mode changes, and submits a message exactly once via Send or IME Send. Empty Send gives a plain explanation. Grace sending is separate from a website's Sign in, Verify or Pay controls. Typed-exchange mic behavior and Type exiting capture are canonical in VOICE 04\. | Dismiss/reopen the composer and send once; no draft loss, duplicate message or unintended website submission. | Composer grows to a bounded readable height and scrolls internally rather than truncating long text; check full-chat and panel states. |
| P0 | **INT 11** | Conversation continuity and reading | Keep the current task's questions, answers and visible speech equivalents through panel/full-chat transitions and ordinary pauses. Show the current task/step above the conversation without an upcoming-step list. Follow new messages only while the user is already at the bottom; otherwise keep their reading position and offer a labeled New response control. | Scroll back, receive a reply and switch between chat/panel: reading is not pulled away and the new response is findable. | At task end show the factual outcome and allow an explicit new conversation; no rich history or receipt-management system is added. Crash may reset chat per ANDROID 09\. |
| P1 | **INT 12** | Guidance belongs beside its target | When anchored guidance is used, show one current target and a short readable label without covering the site's label, value or required control. Reanchor after scroll/keyboard/layout change, or hide stale guidance. Dismissing just the label removes its ring but does not close Grace or end the task; instruction stays available in the panel. | Plain panel guidance is sufficient for the pitch; anchored labels and pointer animation are not new Phase 1 gates. | Verify target anchoring, labeled dismissal and Show guidance on the supported site. No provider-page restyling; decorative pointer motion is optional. |
| P0 | **INT 13** | Keyboard and readable layout | Use actual native keyboard insets. Keep the active field, required website control and Grace's Stop/current instruction reachable. Reflow rather than shrink essential text. Keep workflow and current step when space permits; compact only redundant headings first. Do not hard-code 400dp panel width, 534dp height or the old design-canvas dimensions. DEC 06 confirms nominal 1280 × 800 dp landscape at 320 dpi; usable app/website height, system insets and keyboard footprint are measured values. Omitting a bar from frames is not evidence of additional app space. | Check manual sign-in and chat typing on selected hardware: required controls stay visible/reachable and can be scrolled into view without losing context. | Check enlarged text and declared keyboard/viewport states; use the selected device's available width with a readable website and panel. |
| P1 | **INT 14** | Avoid unnecessary keyboard and window changes | Prefer opening the keyboard only for intentional manual website input or Type, rather than solely because Grace fills an ordinary field. Do not interrupt reading with unsolicited full-screen chat, automatic keyboard reopening or repeated layout changes. Never suppress private manual input or native security dialogs. | Preserve the real browser's working input behavior; keyboard suppression is not a Phase 1 integration gate. | Where the browser integration supports it, fill an ordinary field without opening the keyboard; manual selection still opens it and secure entry remains usable. |
| P0 | **INT 15** | One task and a new request | A detour question stays within the current task. If the user starts an unrelated task while one is unfinished, clarify whether to end the existing assistance and start anew; never silently replace its context or run two controllers. Do not add a multi-task chooser. | Ask a clarification during bill preparation, then request an unrelated task; retain the bill context until the user makes a clear choice. | Record factual status when leaving a task, retaining unresolved submission evidence and personal memory separately. |

# **What Grace must do**

| Priority | ID | Behavior | Phase 1 acceptance | Phase 2 acceptance |
| :---- | :---- | :---- | :---- | :---- |
| P0 | **HELP 01** | Reason from the goal. Resolve the user's goal and missing information, compare relevant options and obtain meaningful choices; never assume that an ambiguous bill mention means payment. | Clarify an ambiguous opening request before assuming payment. Reason through the selected bill task and changed amounts or wording; ask for missing facts and obtain necessary choices. No email, document retrieval or OCR is implied. | Identify missing facts, compare relevant options against stated constraints, recommend with a short reason and obtain meaningful user choices. Adapt rather than replaying a script. |
| P0 | **HELP 02** | Observe before acting. Locate real controls from current origin/page evidence and recheck after navigation or manual input, per INV 01 and INV 05\. | Locate and verify selected live-site controls under INV 01/05 and DEMO 01\. | Also reobserve after navigation/manual input and reject stale/cancelled targets. |
| P0 | **HELP 03** | Populate accurately. Match speech, typing, saved facts and page evidence to the intended field; clarify uncertainty and verify the result. Interpret the complete utterance before taking action. A compound answer such as “Yes, but use Friday and pay the minimum” replaces the earlier amount/date with all understood corrections; a streamed or initial yes must not trigger the old plan. Invalidate conflicting queued actions, retain every understood change and clarify only unresolved details before filling. | Populate/verify ordinary fields from speech, page evidence and approved facts. Test “Yes, but use Friday and pay the minimum” both during Grace's speech and after it finishes: use the complete corrected choice, never the old proposal triggered by yes. Test a partially understood compound correction: retain clear changes, ask only for the unclear detail and prevent stale actions. Dependency: VOICE 02 must work for the during-speech case; BUILD 06 includes it explicitly. Do not remove either timing case. | Match spoken, typed, page and saved facts to fields; verify entered results. Clarify uncertain names, dates, numbers and conflicts rather than inventing details. |
| P0 | **HELP 04** | One step at a time. Complete and check one meaningful step before continuing, per INV 02; routine clicks need no separate approval. | Apply the rule through the selected journey. | Apply the same rule across supported variations; observe USER choice boundaries in INV 02\. |
| P0 | **HELP 05** | User control. Apply INV 04 to spoken controls, touch controls, manual takeover and late callbacks. | Spoken and touch Stop, correction, and basic pause/continue prevent stale queued actions. Explain or stop on unsupported navigation. | “Wait”, “Stop”, “Go back”, “Explain that” and touch controls work during active assistance. Cancel pending actions and speech; late callbacks cannot resume paused work. Manual input pauses conflicting automation. |
| P0 | **HELP 06** | Secrets and access limits. Apply INV 03 through DATA 01 and the selected login path; unsupported challenges follow U02. | Pass DATA 01 on the selected login; handle unsupported challenges under U02. | Pass DATA 01 and U02 across supported sign-in/verification states. |
| P0 | **HELP 07** | Review before commitment. Prepare a consequential review containing recipient/service, action, shared information, date, cost and account/method where relevant. Changes invalidate that review; submission follows INV 06\. | Show and read back the current amount, date and funding account before Grace points at the payment button, then wait for explicit approval under INV 06\. Test corrections requiring fresh confirmation and the website-tap route. Never treat preparation consent as payment approval. | Summarize the consequential details relevant to the task: recipient or service, action, information shared, date, cost, account or method where applicable. Recheck changed details. Per INV 02, INV 06 and VOICE 02\. |
| P0 | **HELP 08** | Verified outcomes. Use evidence-based preparation/submission/outcome states per INV 07; persist unresolved attempt evidence per TXN 01\. | Pass TXN 01–02 and DEMO 02: check real post-submission status and distinguish verified success, verified failure, pending and unknown. | Pass TXN 01 and U05, U08–U11 against actual or appropriately labeled test evidence. |
| P0 | **HELP 09** | Task context. Maintain one task through questions, navigation, correction and ordinary pause per CTX 01\. | Pass CTX 01 through demo questions, navigation, correction and pause. | Pass CTX 01 with manual progress reconciliation on supported journeys. |
| P0 | **HELP 10** | Personal memory. Persist and reuse supported personal facts through restart, with controls and stale-context handling per MEM 01–04 and INV 08\. | Pass MEM 04 with the MEM 02–03 controls. | Pass MEM 01–03 across defined fact types, including reuse in a later supported task. |
| P0 | **HELP 11** | Launch and navigate to the destination. Launch or focus custom Chromium from Home/chat, resolve a verified destination and retain the current task without duplication. | Reach the configured verified destination from Home/chat, passing JOURNEY 02–03. | Also handle an already-open browser without creating a duplicate task. |
| P0 | **HELP 12** | Assist with website login. Find and guide the actual sign-in path, fill only a suitable non-secret identifier and verify authenticated state/account. The user enters secrets and activates Sign in/Verify; apply DATA 01 and U02. For phone-app push approval, explain that Chase needs approval in its app on the user's phone, wait while the user acts privately, then reobserve the browser and verify authenticated state and expected account. A user's “done” or a clicked control is not proof of login. Grace does not operate or approve on the phone. If access remains blocked, use U02. | Support actual signed-out login with private code entry or phone-app approval as encountered. For a code, the user enters it privately and taps Verify. Exercise HELP 12's phone-app branch: verify success from the resulting browser state, not the user's “done”; also test missing approval/no browser transition without falsely claiming success. Apply DATA 01\. CAPTCHA, unavailable verification and other unimplemented challenges may block honestly under U02. Manual push login has been observed once; Grace-assisted handling remains unproven. | Also explain rejected credentials/expired sessions without unchanged repeated attempts and verify resulting authentication. |

## **Checks for what grace must do**

| Requirement | Concrete exercise |
| :---- | :---- |
| **HELP 01** | Say “I got something about my Chase card”; Grace clarifies the goal before preparing a payment, then handles a legitimate change of amount. |
| **HELP 02** | Navigate or manually change the page after an observation; verify the old target is rejected and the current control is inspected. |
| **HELP 03** | Give a compound correction during Grace's speech, repeat after she finishes, then give a partially understood correction. Verify all understood facts are retained, only unresolved facts are clarified, and initial yes never executes the superseded proposal. Compare actual fields with the final choices. Dependency: VOICE 02 for the during-speech case. |
| **HELP 04** | Complete one task step, ask a detour question and resume; no bundled questions or per-click permission prompts. |
| **HELP 05** | Stop while an action is pending, then deliver a late result; no cancelled action resumes. |
| **HELP 06** | Enter a password/code in private entry; inspect model context and logs, then exercise an unsupported challenge. |
| **HELP 07** | Change a date or fee after review; the old review is invalidated and the new consequences are presented. |
| **HELP 08** | Observe prepared, pending and unknown states in appropriate live/internal tests; each reported status matches its source. |
| **HELP 09** | Pause after a choice and manually advance the page; resume with the retained goal reconciled to current state. |
| **HELP 10** | Save, restart, reuse, correct and delete a fact; verify stale chat does not restore it. |
| **HELP 11** | Start from Home with browser closed, then with it already open; reach the verified destination without creating another task. |
| **HELP 12** | Start signed out; fill the supplied identifier, privately enter credentials and verify actual authenticated account rather than assuming a click succeeded. |

# **Core screens and browser**

| Priority | ID | Behavior | Phase 1 acceptance | Phase 2 acceptance |
| :---- | :---- | :---- | :---- | :---- |
| P0 | **MVP 01** | Loading. Basic real loading state; reach usable Home or show a clear failure. | As stated in Behavior. | Distinguish device startup from Grace waiting for a response. Reach Home when the shell is usable, even if Grace's service is unavailable. A recoverable failure offers a useful retry or recovery path instead of an indefinite spinner. Timing targets remain to be measured on hardware. |
| P0 | **MVP 02** | Home. Minimal Home with Grace, browser and native Internet settings access. | As stated in Behavior. | Provide obvious access to Grace, Browser and Internet settings. Return here through the chosen system navigation. No app grid, account setup or future feature placeholders are required. |
| P0 | **MVP 03** | Browser. Custom Chromium on the fork opens the real selected site and exposes actual page state and controls through review, approved submission and outcome verification. Provider-specific handling is allowed; a controlled-site substitute is not. | As stated in Behavior; implement and verify the Phase 1 shell per BROWSER 01–02 and DEC 16\. | Browser shell appearance, controls and defaults per BROWSER 01–02 and DEC 16\. Keep ordinary browsing available when Grace is closed and preserve browser security warnings. |
| P0 | **MVP 04** | Internet settings. Use native settings to connect the demo device and return. No custom connectivity UI. | As stated in Behavior. | Show Wi Fi off, scanning, available networks, connecting, connected, wrong password, no networks and connected without Internet. Permit network selection, secure password entry, retry, disconnect and forgetting a saved network. Support a captive portal if the deployment environment requires one. Return to the prior surface after connecting. |
| P0 | **MVP 05** | Grace chat. Voice request, text fallback, visible transcript, response, correction and Stop in one shared chat UI. | As stated in Behavior. | Support voice and typed input, readable conversation and spoken responses with written equivalents. Distinguish listening, processing, speaking, acting, waiting for the user, paused and failed. Allow correction, interruption and a new task. |
| P0 | **MVP 06** | Assistance beside a website. A simple assistance area keeps the site and current instruction usable, including the demo's keyboard state. While an address is being typed, the browser's tab strip and toolbar keep their full size; the keyboard shrinks only the website area (DEC 16, DEC 20). | As stated in Behavior. | Keep the page and the current instruction usable together; preserve context between full chat and the browser. Opening the keyboard must not hide required input or controls. Reuse the prior full chat and side panel direction as a proposal, subject to hardware layout review. |
| P0 | **BROWSER 01** | Familiar senior-focused Chromium shell. Phase 1 includes finalizing and implementing the Soft Figtree browser design, usable without Grace; this supersedes the earlier retain-existing-UI-only scope. Preserve recognizable browser navigation, readable site identity, Chromium security warnings and necessary site-permission controls. DEC 16 owns features and defaults. Phase 1 also includes page zoom: a visible browser control that makes the text and images of the website being viewed larger or smaller (DEC 16 page-zoom addition). It is built and verified in Phase 1 but is not part of the pitch. Test shell states (toolbar, tabs/overflow, address entry, keyboard and Grace open/closed) separately from signed-out Chase, signed-in account and payment review. No provider-page restyling. Shaw must assess the added shell work and revise delivery estimates. | Implement the approved Soft Figtree shell and DEC 16 Phase 1 behavior on the fork. Check browser-only, docked Grace, keyboard, tab overflow and Close browser at enlarged text. Preserve security warnings/required permission handling and pass INT 13/DEP 02 on actual Chase. A mock-up is not implementation or on-device proof. Page zoom: make a Chase page and one other site larger and smaller on the fork; text and images scale together, the browser chrome and Grace keep their size, and anchored guidance reanchors (INT 12). Page zoom is not demonstrated in the pitch and is not a GATE 08/09 condition. | Complete design depth and additional supported browser states without weakening DEC 16 or adding deferred features implicitly. |
| P0 | **BROWSER 02** | Senior-focused browser shell. Prioritize recognizable navigation, readable domain identity, clearly separated Grace controls and recovery under INT 06\. Chromium remains usable without Grace; no provider-page restyling or blanket safe-site badge. CTX 01 stores state, INT 11/UI 01 show current task/step/turn. DEC 16 is the single home for feature visibility, tab behavior, address entry, loading and Close browser. Device-wide navigation is ANDROID 01; do not infer its behavior from omitted controls in mock-ups. Browser Back/Forward do not replace a device-wide way Home. Use the enlarged-text frames and real DEP 02 viewport evidence, not old fixed panel dimensions. | Build the approved shell under BROWSER 01/DEC 16; verify ordinary browsing without Grace, readable site identity and clearly distinguished closing controls. For DEC 16 tab behavior, exercise each least-recently-used eviction in the example, verify the selected tab stays visible, preserve opening order in strip/overflow and verify the hidden count. Narrow the browser, including by docking Grace: hide least recently used non-selected tabs until it fits without a fixed count threshold. Pass browser/panel/keyboard usability on device and record actual viewport, zoom and font settings. Switch between two loaded tabs: each returns at once with its scroll position and open panels kept, and no reload, fade or loading indicator. Type an address with the keyboard open: the tab strip and toolbar keep their size and Go is shown. | Extend verified shell states and accessibility/usability refinements. Hidden optional features receive no new work unless an approved journey needs them. |

## **Checks for core screens and browser**

| Requirement | Concrete exercise |
| :---- | :---- |
| **BROWSER 01** | Phase 1: confirm readable zoom, exercise the page-zoom control larger and smaller outside the pitch script, and pass INT 13 with retained Chromium controls/security warnings. Phase 2: inspect the named shell states and the three separate website scenarios, including enlarged text and DEC 16 defaults. |

Phase 1 test is the Behavior column; Phase 2 test is its acceptance column.

# **Voice and responses**

| Priority | ID | Behavior | Phase 1 acceptance | Phase 2 acceptance |
| :---- | :---- | :---- | :---- | :---- |
| P0 | **RESP 01** | Lead with relevant information. Short, relevant language with no unnecessary introductions in the selected journey. | As stated in Behavior. | State what matters for the current step first. Omit repeated greetings, acknowledgements and introductory explanations. Use concise plain language; expand when needed or requested, without a rigid word limit. |
| P0 | **RESP 02** | One clear question. Apply INV 02 in the chosen journey. | As stated in Behavior. | Supply only the context for one current decision, per INV 02\. |
| P0 | **RESP 03** | Meaningful progress feedback. One brief current-step status at meaningful transitions. | As stated in Behavior. | Explain transitions such as “I'm checking what's due.” Avoid narrating every click. Show the current step and whose turn it is. |
| P0 | **RESP 04** | Correction without blame. Apply HELP 03 to the selected spoken/saved-value correction. | As stated in Behavior. | Apply HELP 03, MEM 02–03 and INV 08 without blame or losing progress. |
| P0 | **RESP 05** | Accurate certainty and outcome. Report observed status under INV 07 with a usable next step. | As stated in Behavior. | Distinguish saved information, live evidence and uncertainty under INV 07\. |
| P0 | **RESP 06** | Respectful and consistent presentation. Respectful adult tone, readable transcript and simple consistent review and result presentation. | As stated in Behavior. | Use an adult tone, familiar words and concrete labels. Avoid pet names, excessive praise, “this is easy” and unsupported reassurance. Readable captions preserve the spoken message; cards organize choices, review and results without conflicting instructions. |
| P0 | **VOICE 01** | Voice exchange and microphone. Voice is primary for intent, ordinary information, choices, questions and corrections; private sign-in remains manual; final payment is submitted only by the user's website tap under INV 06 (DEC 21)\. Talk starts a voice exchange. During an active unmuted exchange, Grace's question opens listening; its concluding statement ends the exchange with mic off. Stop listening ends it and suppresses reopening until Talk. Silence timeout ends capture with a readable Talk/Type prompt, never an inferred answer. A tapped answer cannot activate an inactive mic; during an active exchange the next question/statement follows the same rule. Explicit mute wins; no wake word/background listening. Interruption is VOICE 02, typed-mode/mic boundaries VOICE 04, detected unusable speech VOICE 05\. | Test Talk, question/statement endings, explicit Stop listening, silence timeout and tapped answers with mic active/inactive. Confirm visible mic status and no inferred consent; pass separate VOICE 04/05 tests. | Apply the exchange state map across supported tasks, respecting mute and DEC 10 timing acceptance. |
| P0 | **VOICE 02** | Barge-in and audio ownership. During an active voice exchange, interruption stops Grace's speech, preserves delivered text, accepts the user and prevents unfinished actions. Grace's audio cannot count as a user answer. When muted, touch Pause and Stop remain available; show that spoken commands require reactivating listening. | Interrupt active speech/actions; touch Pause/Stop remain available while muted. | Verify late action suppression and prevent Grace's audio from answering user choices. |
| P0 | **VOICE 03** | Thinking time and preferences. Ask one question, allow hesitation and never use silence as consent. Explain website timeouts separately from the user's pace. Offer Repeat, plain language explanations, basic slower or faster speech, a readable default and enlarged text through existing controls where possible. These preferences can use the local memory store; no onboarding or settings suite is needed. | Allow hesitation, basic Repeat, readable default and appropriate default pace. | Also support basic slower/faster speech and enlarged text through existing controls/preferences; explain site timeouts separately. |
| P0 | **VOICE 04** | Typed exchange and Type exit. Type during listening ends capture and automatic mic reopening, opens the composer and preserves the existing draft/task context. A typed exchange never opens the mic, including after Grace asks a question. Only explicit Talk starts voice again; website input is never redirected into chat. | Type a draft, activate Talk, then choose Type while listening: capture stops and the draft survives. Send a typed question and receive a question back: mic remains off until Talk. | Apply across full chat/panel, keyboard dismissal and available speech-error fallbacks; INT 08/10 own composer/context behavior. |
| P0 | **VOICE 05** | Detected but unusable speech. When speech is detected but no usable request can be recovered, ask once: “I didn't catch that. Could you say it again?” After a second consecutive unusable utterance stop listening and offer Type plus the existing Talk button for deliberate retry. No new retry control, automatic loop or guessed action. Reset after usable input or explicit Talk retry. Silence belongs to VOICE 01; understood but ambiguous information belongs to U03. | Test first/second unusable utterances: one repeat request, then mic off with Type/existing Talk. Separately test silence and an understood ambiguous amount; neither is collapsed into this handler. | Apply the same bounded behavior across supported contexts, preserving task state and distinguishing recognition failure from U03 clarification. |

## **Checks for voice and responses**

| Requirement | Concrete exercise |
| :---- | :---- |
| **RESP 01** | Ask what is due; the response starts with the relevant fact, with expansion on request. |
| **RESP 02** | Present two unrelated missing choices; Grace asks and waits for one at a time. |
| **RESP 03** | Navigate between meaningful steps; one useful status appears, without click-by-click narration. |
| **RESP 04** | Correct an old email; current form edit and saving the fact are handled as distinct actions. |
| **RESP 05** | Hide a required page fact; Grace states what is missing and a usable next step without false reassurance. |
| **RESP 06** | Compare speech, caption and review card for one step; messages agree and use respectful adult language. |
| **VOICE 01** | Talk starts listening; questions/statements during active voice follow the state map. Stop listening prevents reopening until Talk; silence produces a readable prompt, and a tapped answer does not start an inactive mic. Test VOICE 04 and VOICE 05 separately. |
| **VOICE 02** | Interrupt spoken output, then mute; verify delivered text stays visible, Grace audio is not a user answer and touch Stop works. |
| **VOICE 03** | Pause before answering, request Repeat and change pace/text settings; verify no silence approval and a distinct explanation of any website timeout. |
| **VOICE 04** | Choose Type while listening and verify capture stops without losing the draft. Continue typing through Grace's question; mic stays off until Talk. |
| **VOICE 05** | Produce two detected-but-unusable utterances: exactly one repeat prompt, then mic off with Type/existing Talk and no new retry button. Verify silence and a meaningful ambiguous amount use separate handlers. |

# **Senior experience and shared interface**

| Priority | ID | Behavior | Phase 1 acceptance | Phase 2 acceptance |
| :---- | :---- | :---- | :---- | :---- |
| P0 | **UI 01** | Turn ownership and legibility. Use an adult tone without excessive praise. Show the current step and whose turn it is: Grace working, waiting for user, waiting for website, paused or finished. After a detour: “We've checked the bill. Next is choosing how to pay.” Use descriptive labels, generous touch targets, clear contrast and visible speech equivalents in Grace's UI. Do not promise to redesign arbitrary websites. | Verify adult tone, current step/turn, captions, contrast and usable controls in the pitch journey. | Verify return from detours and the declared working/user/website/paused/finished states. |
| P0 | **UI 02** | Shared response formats. reuse short messages, a question or small choice set, a consequential review summary and an outcome. Working, asking and recovering are states of the same assistance area; keep controls stable. A recommendation has a short reason and one meaningful user decision. Extensive alternative browsing, adaptive personalities and a sophisticated response formatting framework are out of scope. Grace-owned controls must never fail silently. When unavailable, explain why visibly or on interaction and provide a usable next step; prevent duplicate actions. Unavailable controls need not appear executable. Do not replace or restyle website-owned controls. | Reuse stable message/question/review/outcome controls. Exercise an unavailable Grace control and a repeated tap: the reason is understandable and no duplicate action occurs. | Add the declared recovery states and recommendations with a short reason and one decision. |
| P0 | **UI 03** | Device readability. Phase 1 requires readable text, clear contrast, usable touch controls, visible speech equivalents and working volume; basic Repeat and an appropriate default pace must work. Phase 2 completes the defined default and enlarged text states, basic pace adjustment and their on-device checks. Full specialist accessibility certification remains outside scope. Do not assume all seniors need the same pace or explanation. | Check readable default text, contrast, touch, captions, volume, Repeat and default pace on hardware. | Also check enlarged text and pace adjustment; no full specialist certification. |

## **Checks for senior experience and shared interface**

| Requirement | Concrete exercise |
| :---- | :---- |
| **UI 01** | Ask a detour question and return; verify current-step/turn indicators, descriptive controls and visible speech equivalents. |
| **UI 02** | Exercise working, asking, review and recovery in the same assistance area. Tap an unavailable control and repeat an action; verify an explanation, stable controls and duplicate prevention. |
| **UI 03** | Check text, contrast, touch controls, captions, volume and default pace on hardware; Phase 2 also checks enlarged text and pace adjustment. |

# **When the task does not go to plan**

| Priority | ID | Behavior | Phase 1 acceptance | Phase 2 acceptance |
| :---- | :---- | :---- | :---- | :---- |
| P0 | **U01** | Unclear biller or mismatched account. Ask one relevant question: “Which company?” Explain a specific address or account mismatch before proceeding. | Clarify provider or explain and stop before private entry or payment if identity does not match. | Required handling: clarify or recover. Do not guess an origin or enter private data on an unverified site. Saved facts do not override conflicting current evidence. |
| P0 | **U02** | Login failure, expired session or verification code. “The website needs you to sign in. I'll keep our place.” Offer secure manual continuation or end. | Support selected login and private manual verification-code entry. User types the code and taps Verify; Grace checks the resulting page. For phone-app push approval, use HELP 12's canonical branch and verify browser/account state. CAPTCHA, unavailable verification or other unimplemented challenges may stop with a specific explanation and secure manual continuation or end. No automatic code retrieval, phone control or account recovery. | Required handling: explain and block if access is unavailable. Verify login from the resulting page rather than a click. Explain rejected credentials and permit a user directed correction without repeated unchanged attempts. Pause private observation; no secrets in chat or claimed code retrieval. Unsupported recovery, inaccessible codes and CAPTCHA may end as blocked. |
| P0 | **U03** | Misheard or outdated information. “Did you mean \$84.20?” For “That's my old email”, correct the field and ask separately whether to remember the change. | Demonstrate one spoken correction and separate saving that detail from changing the current field. | Required handling: correct and recover. Never guess an uncertain amount. Change only the intended field; invalidate dependent plans. A form edit does not silently change memory or provider profile; a saved fact is not authority to overwrite contradictory biller evidence. |
| P0 | **U04** | Pause, explanation or changed choice. Handle “Wait”, “What does scheduled mean?” or “Use Friday instead.” Then return to the current step. | Demonstrate Stop and basic pause/continue; explain when a different requested recovery is unsupported. | Required handling: pause and recover. Per INV 04; retain context, clarify the exact date if needed and reobserve before continuing. Late results cannot apply the old choice. |
| P0 | **U05** | Already paid or scheduled. “This account shows a payment scheduled for November 4\. I'll leave it as it is.” | Read and match available status; block a duplicate or unresolved case. | Required handling: prevent duplicate. Match current status to the same bill and account; do not prepare a duplicate. If risk stays unresolved, explain and stop. Never invent payment or autopay state. |
| P0 | **U06** | Changed amount, fee or date. “The total is now \$87.20 because of a \$3 fee. Would you like to continue with that or leave it?” | Detect changed consequential details; renew review or stop. No silent acceptance. | Required handling: renew review. Invalidate the earlier review and recheck. Per HELP 07\. Explain a date after the due date without promising no fees. |
| P0 | **U07** | Invalid field or changed page. Explain the rejected field and fix it with the user while retaining other progress. | Handle one known validation correction; stop clearly on unsupported controls or layout. | Required handling: bounded recovery or block. Relocate controls and recheck validation. After one unchanged failed retry, offer manual continuation or end rather than repeat the same approach. |
| P0 | **U08** | Missing method or decline. Explain the provider's actual message; offer manual continuation or end. | Read the observed message and stop; no enrollment, automatic method change or inferred cause. | Required handling: explain and block. Never infer insufficient funds, enroll a method or try another one automatically. Stop preparation or record the observed decline. |
| P0 | **U09** | Connection or service fails before Pay. Explain the specific failure and offer appropriate retry, Internet settings, manual continuation or end. Say no payment submitted only if known. | Stop actions and state what is known; basic retry is optional. Treat any possible submission as unknown. | Required handling: recover or block. Stop actions, preserve context and reobserve on reconnect. Typing helps a speech failure only if reasoning works; it cannot repair a model outage. Possible submission goes to U10. |
| P0 | **U10** | No confirmation after Pay. “I can't confirm whether that went through. Don't pay again yet; let's check the account.” | Required in Phase 1: after either submission route, check provider status and preserve unresolved evidence through crash/restart. Pending or uncertain blocks another payment until resolved. A verified failure permits a proposed retry only with fresh approval under TXN 02\. | Required handling: preserve uncertainty. Preserve unresolved attempt evidence through crash or restart; check provider status, never automatically resubmit. Remain unknown if evidence is unavailable and explain how to reach provider support. |
| P0 | **U11** | Manual activity or Stop after Pay. Reconcile the actual screen. “I'll stop taking actions. The payment may already have been sent.” | Stop or corrections cancel conflicting queued actions before submission. After possible submission, Stop cannot reverse a provider request; preserve evidence and check the actual status under TXN 01–02. Do not claim cancellation or submit again while unresolved. | Required handling: reconcile and protect outcome. Per INV 04 and INV 08, stopping Grace cannot cancel a provider request already sent. Never call this payment cancellation. Check the actual outcome under TXN 01–02 before any further attempt; only verified failure and fresh approval permit a retry. “Go back” navigates; it does not reverse a submitted transaction. |
| P0 | **U12** | Correct or delete memory. Review, correct or forget details, then confirm the change. Explain a submitted payment is unaffected. | Persist correction or deletion and invalidate stale fills; memory deletion cannot erase the transaction guard. | Required handling: apply memory control. Persist changes, invalidate queued fills and prevent restoration from old chat. Deleting memory does not erase unresolved transaction evidence. |

# **Android integration**

| Priority | ID | Behavior | Phase 1 acceptance | Phase 2 acceptance |
| :---- | :---- | :---- | :---- | :---- |
| P0 | **ANDROID 01** | System navigation and return Home. The former native three-button choice is superseded pending confirmation of the fork's actual navigation. Frames omit the navigation bar, but this does not prove the running device has no bar, uses gestures or exposes that area to apps. Shaw records current navigation and how Home is reached from Chromium, Grace and Internet settings. Camilla and Shaw then choose a consistent, understandable device-wide exit with readable targets under UI 03; browser Back/Forward/Close alone are insufficient. Do not add a duplicate browser Home or separate Home screen button. Device Home pauses conflicting browser work and preserves conversation/task context; returning alone does not resume automation. Resume reobserves under INT 05; manual page changes follow INT 06\. No invisible automation. | Before finalizing navigation/layout, verify on the actual fork whether buttons, gestures or neither are present, how Home is reached from all three surfaces and which system insets apps can use. Demonstrate the selected understandable exit and pause/context behavior. Until confirmed, mark frame navigation and gained height provisional; do not claim a fixed 48dp gain. | Refine the confirmed device-wide model with usability evidence across enlarged text and keyboard states. Do not rely on untested recognition of native symbols or hidden gestures. |
| P0 | **ANDROID 02** | Keyboard, focus and text editing. Native keyboard works in the selected login and form; no hidden required controls. | As stated in Behavior. | Reuse the system keyboard and editing controls. Handle insets and focus changes. Design verification: Show chat input, website fields and private entry with keyboard open. |
| P0 | **ANDROID 03** | Microphone and other required permissions. Phase 1 may pre-grant microphone access on the prepared device. If access is denied or revoked, stop dependent voice/capture honestly; Type is available only if reasoning works. The complete denial/recovery flow is Phase 2\. | Verify prepared mic access. If access disappears, no voice/capture continues and the status explains the block. Full denial-recovery UI is not a Phase 1 gate. | Request only what the selected implementation needs at the point of use. Denial leaves typed chat available. Design verification: Explain the request and provide recovery after denial. |
| P0 | **ANDROID 04** | Screen observation or control access. Distinguish permission being available from Grace actively reading. Show a visible “Grace is reading this page” state only while observation is active, plus paused/ended states and Stop. Add a consent dialog only if the integration requires it; never bypass native access requirements or private-entry protections. | Verify visible active/paused/ended observation states and Stop. Access revoked or unavailable stops dependent actions honestly. No additional consent dialog unless required by the integration. | Decide how consent and visible access state work for the chosen browser and system integration. Design verification: Show active, paused and ended observation; avoid unnecessary duplicate prompts. |
| P0 | **ANDROID 05** | Status and basic device controls, shown in Grace's system rail (revised 2026-11-09, Camilla; Shaw confirmed Grace can draw her own status display). The rail sits on the left of Grace's frame and is always on screen. Top to bottom: status (battery, then time) with no tile; system controls as soft glass tiles (Date, Internet, Settings, Home); Ask Grace at the bottom. A tile means a button; bare means status. Battery and Internet states, sizes and tokens follow the design system's System rail section. Volume, brightness and power keep Android's working controls; no redesign. | As stated in Behavior. | Show battery and time in the rail. Internet is always shown and always tappable: it opens Wi-Fi settings to fix or switch networks. Every rail tile has a spoken name and works with TalkBack and Switch Access. Retain volume, brightness and power controls needed to operate the device. Design verification: check readability, reachability and behavior alongside Grace in every battery and Internet state, and with reduced motion (the very-low battery pulse stops). |
| P0 | **ANDROID 06** | Sleep, wake and lock. Stop automation on sleep or lock; fresh observation before explicit continuation. | As stated in Behavior. | Pause assistance when the device sleeps or locks. Resume requires an explicit user action and fresh observation. Design verification: Decide whether the prepared MVP device uses the existing lock screen or a simple wake surface. |
| P0 | **ANDROID 07** | Security warnings and permission prompts. Preserve Chromium's security warnings, checks and required permission controls; never bypass protections or silently approve prompts. Grace must not obscure them. Preservation is a behavioral requirement, not a blanket prohibition on visual styling. Phase 1 retains the existing native/browser prompts rather than adding a custom prompt redesign. Keep prompts reachable and readable alongside the custom shell, Grace panel and keyboard. After a prompt, reflect the actual result: return to the task only where access permits; denial or a security block may require a truthful blocked state, not automatic continuation. | As stated in Behavior. | Preserve security meaning, choices and protections in any explicitly approved presentation refinements. Verify placement, readable text, focus, layering and access to required controls with Grace/keyboard open. Exercise approval, denial and security-block outcomes: communicate the actual state, retain task context and continue only where permitted. Do not imply every prompt can be dismissed into a successful continuation. |
| P0 | **ANDROID 08** | Connectivity or service failure. Explain loss of service or connectivity; stop actions and allow retry or manual continuation. | As stated in Behavior. | Distinguish no Internet from Grace service, speech or website failure. Design verification: Provide a specific explanation and usable retry, type, manual browsing or end action. |
| P0 | **ANDROID 09** | Crash, restart and recovery. Stop active work safely; personal facts and unresolved submission evidence survive. If submission may have occurred, preserve uncertainty and check provider status before another attempt. No automatic task recovery or resubmission. | As stated in Behavior. | Safely restart the shell and reset the active task; full task resumption after a crash is out of scope. Personal memory and unresolved submission evidence persist. Design verification: Show any unknown outcome and check status before another payment attempt. |
| P0 | **ANDROID 10** | Native UI reuse. Retain native Android controls wherever they meet the demo's needs. These are integration states to verify, not nine new custom screens. The five core surfaces remain the inventory; saved details review lives within Grace chat. | Reuse working native controls and chat-based saved-details review. | Verify all declared Android integration states without introducing nine separate custom screens. |

## **Checks for android integration**

| Requirement | Concrete exercise |
| :---- | :---- |
| **ANDROID 10** | Verify required native controls rather than adding nine custom screens; saved-details review remains within chat. |

Phase 1 test is the Behavior column; Phase 2 test is its acceptance column.

# **Memory and task context**

| Priority | ID | Behavior | Phase 1 acceptance | Phase 2 acceptance |
| :---- | :---- | :---- | :---- | :---- |
| P0 | CTX 01 | Single-task working context. Maintain working context for one task: goal, facts and sources, destination, choices, corrections, step and actual outcome. Ordinary pause preserves it; reconcile the screen before continuing. A crash may require task restart but must preserve personal memory and any unresolved submission evidence. | Keep task goal/facts/sources/destination/choices/corrections/step through ordinary pause. | Also reconcile manual progress; crash may reset task while MEM and TXN evidence survive. |
| P0 | **MEM 01** | Fact types and reuse. Useful personal details must persist across tasks and sessions on the prototype device, including after an application or device restart. Grace can reuse relevant saved details to populate fields, while making their use understandable and asking when a detail is ambiguous or may have changed. Initial detail types are name, contact information, address, task relevant preferences, a user selected biller association with a verified destination, and a non-secret sign-in identifier stored per biller with approval. Amounts due, balances and payment status are fresh task evidence, not persistent personal facts. Passwords, verification codes and payment secrets are excluded from personal memory. | Persist the approved MEM 04 fact set locally and distinguish saved facts from fresh site evidence. | Support name, contact details, address, relevant preferences, user-selected biller/verified destination and approved biller-specific sign-in identifiers. Email remains a general contact fact. Reuse facts with understandable feedback; passwords/codes remain excluded. |
| P0 | **MEM 02** | Review and save controls. Provide review, correction and deletion through Grace, with visible confirmation and a simple saved details view reachable from chat. Support voice requests such as “What do you remember about me?”, “Change my address” and “Forget my phone number”, plus touch controls. Clarify ambiguous edits or deletion targets. Let the user choose which proposed details to remember and clear all saved personal details. Use relevant saved facts with visible feedback rather than repeated use permission; clarify uncertainty, sensitivity or consequential choices. Changing a current field, updating Grace's memory and modifying a provider account are distinct actions; one does not silently authorize the others. | Review, correct, delete and choose saves for MEM 04 by voice/touch with confirmation; clear all. | Handle the declared voice examples, ambiguous edits and saved-details view; clarify uncertainty/sensitivity and keep provider/form edits distinct. |
| P0 | **MEM 03** | Deletion and stale context. Corrections must update future retrieval and filling. Deleted details must stop appearing in retrieval and must not be silently recreated from older chat context. Review unsent form fields that already contain a deleted detail with the user; do not equate forgetting a fact with clearing a website form. Deletion does not retract information already submitted to a website; distinguish that outcome clearly. Invalidate queued fills or plans that refer to a corrected or deleted fact. Browser sessions and minimal unresolved submission evidence are separate from personal memory; clearing saved details does not cancel or erase a provider transaction. | Persist correction/deletion and invalidate stale fills without deleting the transaction guard. | Also check prior chat, queued plans and unsent fields; explain that submitted information cannot be retracted by memory deletion. |
| P0 | **MEM 04** | Phase 1 initial facts. Phase 1's initial persistent facts are name, contact email, biller and an approved biller-specific non-secret sign-in identifier for one identity. During preparation, the account owner supplies and approves saving these facts through Grace chat; staff may assist without creating an onboarding flow or profile application. Do not seed invented personal facts or silently extract a profile from the website. Demonstrate reuse after restart and conversational review, correction, deletion and save choices by voice or touch. Read the current bill, status and available payment method afresh from the actual site. For Chase, describe a funding bank account actually shown on the site, using its masked identifier, rather than claiming “you usually pay with …”; a remembered preference requires an explicitly saved preference and is not part of this initial fact set. The operator can clear personal memory without changing the real provider account. Phase 2 completes the defined fact types, presentation and edge cases. Cloud login, cross-device sync and companion setup remain excluded. Clearing memory never cancels or deletes a provider transaction or retained unresolved attempt evidence. The Chase username is the first instance of MEM 01's biller-specific sign-in identifier type; save it only with the owner's approval. Contact email stays a general fact, not an assumed Chase username. | Owner approves the name, contact email, biller and biller-specific sign-in identifier in chat. Persist/reuse/review/correct/delete approved facts across restart; do not save an identifier without approval. | Extend through MEM 01–03 rather than expanding Phase 1 fact requirements. |

## **Checks for memory and task context**

| Requirement | Concrete exercise |
| :---- | :---- |
| CTX 01 | Navigate, pause and resume; reconcile goal, sources, choices and step with current screen. Crash handling follows ANDROID 09 and TXN 01\. |
| **MEM 01** | Save a relevant approved fact, restart, reuse it on a later supported task and distinguish it from freshly read balance/status. |
| **MEM 02** | Ask what is remembered, edit one ambiguous fact, delete one and clear all by voice/touch; verify confirmations and distinct form/provider changes. |
| **MEM 03** | Delete a fact while a fill is queued; restart and check old chat cannot restore it, then review already-filled unsent fields with the user. |
| **MEM 04** | Owner approves name/contact email/biller and the Chase sign-in identifier; restart and reuse them on the correct biller, then correct/delete and verify approval and site scoping. |

# **Engineering and private data**

| Priority | ID | Behavior | Phase 1 acceptance | Phase 2 acceptance |
| :---- | :---- | :---- | :---- | :---- |
| P0 | **ENG 01** | Architecture and build selection. Retain the established direction of an AOSP fork, lifecycle owning launcher and custom Chromium. Prefer direct browser integration for page understanding and actions. The Android version, hardware, browser build, integration method and inference services must be confirmed by Engineering; the earlier tentative Android 11 and device notes are not final selections. | Confirm the device/build/integration selections in DEC 06 and prove actual custom Chromium on the fork. | Retain AOSP launcher/browser architecture and validate the declared supported environment. |
| P0 | **ENG 02** | Shell without inference. The shell and Internet settings must remain usable when cloud inference fails. The MVP promises online assistance; offline assistance is outside scope. | Keep shell and Internet settings usable during cloud inference failure. | Same shell availability requirement; offline assistance stays excluded. |
| P0 | **ENG 03** | Service provisioning. A staff prepared device must be able to access the required Grace services without customer account setup. Engineering must define device provisioning, revocation and service authorization without exposing service credentials in the interface. | Staff provisioning and service authorization work without customer signup or exposed credentials. Document the revocation procedure; a successful revocation demonstration is deferred to Phase 2\. | Complete the rule for the supported deployment; no Grace cloud-login flow. |
| P0 | **ENG 04** | Execution policy enforcement. Keep task and operation identifiers, current observation, safe references to selected values and action results. The execution layer enforces active task state, valid targets and the final submission boundary; the model cannot bypass these checks. Per INV 01\. | Enforce active task state, valid targets and submission limits outside the model. | Retain operation/source identifiers and prevent model or website content from bypassing execution policy. |
| P0 | **ENG 05** | Redacted diagnostics. Correlate redacted browser, speech and error events for engineering diagnosis of the required happy and unhappy paths. A full analytics platform or trace viewer is out of scope. | Correlate redacted speech/browser/error events for selected path failures. | Diagnose full declared happy/unhappy paths; no analytics/trace-viewer product. |
| P0 | **DATA 01** | Private capture and accidental dictation. Do not solicit passwords, codes or payment secrets by voice. Redact private browser fields before model or vision transmission; pause capture if that cannot be assured. If a secret is spoken accidentally, remove detected secret text from subsequent context and logs; do not promise it could not have reached the speech service before recognition. | Do not solicit secrets by voice; redact before model/vision transmission or pause capture. Remove detected accidental secret text from subsequent context/logs. | Apply the same private-entry and accidental-dictation constraints to supported variations without promising speech-service exclusion before recognition. |

## **Checks for engineering and private data**

| Requirement | Concrete exercise |
| :---- | :---- |
| **ENG 01** | Confirm actual device, Android build, Chromium and inference/integration choices; demonstrate launcher/browser lifecycle on that build. |
| **ENG 02** | Disconnect inference while retaining network/settings access; the shell and Internet settings remain usable. |
| **ENG 03** | Phase 1: provision and authorize the prepared device without exposing service credentials; inspect the documented revocation procedure. Phase 2: demonstrate revocation and the resulting honest stop. |
| **ENG 04** | Attempt a stale operation, cross-task callback and website request for unrelated memory; execution-layer policy rejects each. |
| **ENG 05** | Trace one failed browser/speech task by operation identifiers without exposing private fields; no analytics platform is required. |
| **DATA 01** | Verify redaction before model/vision transmission or pause capture; test accidental secret text removal from later context/logs without claiming retroactive speech-service exclusion. |

# **Payment submission boundaries**

| Priority | ID | Behavior | Phase 1 acceptance | Phase 2 acceptance |
| :---- | :---- | :---- | :---- | :---- |
| P0 | **TXN 01** | Unresolved submission guard. Before guiding the user to the final submit button, persist reviewed biller and masked account or bill identity, amount, selected date, review time and an unresolved submission window. Record observed submission and provider evidence. If submission cannot be ruled out after a crash, treat it as unknown and check current status before another attempt. Historical local status is not proof of current account state. | Required in Phase 1 for the website-tap route. Persist reviewed masked identity, amount/date/review time and unresolved window before submission; verify provider outcome and preserve unresolved evidence across restart. | Persist masked identity, amount/date/review time/unresolved window before user submission; observe provider result, preserve unresolved state across restart and check current status. |
| P0 | **TXN 02** | Payment result and retry. Support website-tapped payment under INV 06\; Grace never submits (DEC 21). Verify the actual provider result; report confirmed, pending, verified failure or unknown accurately. Investigate pending/unknown before another submission; absence of confirmation alone does not prove failure. On verified failure, explain the issue, correct it where supported and offer another attempt with fresh approval. Never retry automatically or erase unresolved evidence. | Exercise the website-tap route, changed details requiring fresh approval, verified failure with fresh-approved retry, and pending/unknown preventing another submission. Use labeled internal tests for unavailable failure branches, never fabricated live-site outcomes. | Apply the same approval/outcome/retry rules across expanded supported journeys and recovery states. |

## **Checks for payment submission boundaries**

| Requirement | Concrete exercise |
| :---- | :---- |
| **TXN 01** | Interrupt after possible submission; restart and verify unresolved evidence persists and blocks duplicates until current provider status resolves it. |
| **TXN 02** | Exercise verified failure with an offered, freshly approved retry; separately test pending/unknown and missing confirmation without allowing another submission. Distinguish real-site evidence from labeled auxiliary tests. |

# **Live demonstration and test operations**

| Priority | ID | Behavior | Phase 1 acceptance | Phase 2 acceptance |
| :---- | :---- | :---- | :---- | :---- |
| P0 | **DEMO 01** | Real-site evidence. Use the independently operated provider website and existing controls in custom Chromium. Verified address configuration and provider-specific control mappings are allowed; replacing the site, adding artificial task hooks or fabricating live state is not. Fixtures can support labeled internal failure tests only. | Demonstrate the selected real journey live; recordings are for circulation, never a backup or acceptance substitute. | Validate actual provider outcomes in the declared supported environment; no fake receipt may count as completion. |
| P0 | **DEMO 02** | Phase boundary. Phase 1 completes one real Chase bill-payment journey, including submission by the user's own website tap and actual outcome verification under INV 06–07 and TXN 01–02. Review-only rehearsal is useful but does not alone prove end-to-end completion. Exact dialogue is flexible; truthful status and understandable guidance are required. Phase 2 adds the remaining MVP depth. | Demonstrate the website-tap route and verified provider outcomes; use preparation-only repetitions per TEST 04/GATE 07 without paying every time. An actual payment is required to prove end-to-end completion; no repeat-payment count is prescribed. | Exercise actual provider outcome verification when legitimately available; unavailable/destructive branches use labeled internal tests. |
| P0 | **TEST 01** | Separate preparation, payment and failure measures. Successful-preparation rate \= successful Home-to-review runs / attempted supported preparation runs. End-to-end payment completion rate \= runs with verified intended payment outcome / runs designated as payment-completion attempts. Correct-failure-handling rate \= correctly handled failure cases / exercised failure cases. Record all attempts and distinguish live from auxiliary tests; safe stops and review-only runs never count as payment completion. | GATE 01 is a smoke check only. Pitch readiness also requires the floor/conditions agreed under DEC 10\. | Use declared supported environment and phase acceptance, not arbitrary-site or senior-usability claims. |
| P0 | **TEST 02** | Prototype and pilot participants. A recruited senior is not a Phase 1 bill-payment gate. Optional early observation with an older adult can assess nonfinancial voice interaction, comprehension, correction and Stop; it does not establish independent bill-payment completion. A willing senior who already uses the selected provider may optionally demonstrate with their own account. Testing bill payment with seniors before a pilot requires their own accounts and appropriate preparation, permission and data-handling arrangements; do not assign someone else's account as a substitute. The standalone data-handling document remains out of prototype scope and is required before the real-user pilot. | No mandatory senior recruitment or financial-account rehearsal. | Before pilot financial testing, use participating seniors' own accounts with appropriate preparation and data-handling arrangements. |
| P0 | **TEST 03** | Identity switching and exploratory results. Use one identity at a time. Clear the former owner's local saved facts and browser session before switching, without deleting unresolved submission evidence. Exploratory additional-account/site results live in one shared test log: alias, date, outcome, blockers and site-specific handling, with no secrets or full identifiers. No second-site pass criteria or implicit support commitment. | Use own accounts per DEC 01 and keep exploratory results distinct from primary acceptance. | Any expansion of declared supported scope requires Camilla's decision. |
| P0 | **TEST 04** | Pitch preparation. Before the pitch, Camilla manually pays the balance down so the displayed amount is small, allowing time to check the actual updated balance and pending-payment status. This is owner preparation outside Grace. Rehearse startup, initial memory entry, secure login, network recovery and an accurate spoken explanation of implemented service transmission, persistence, secret exclusion and deletion. Choose the rehearsal type before starting: a resume rehearsal (pause, manual progress, Resume) needs no reset and retains paused context. A fresh counted run clears prior assistance state, explicitly signs out of the provider and returns to Home. Use conversational abandonment/replacement under INT 07 only if unfinished assistance remains. Keep approved memory unless testing deletion; preserve unresolved submission evidence under GATE 07\. | Operate live under GATE 09; never fabricate a smaller balance or ignore a pending payment. | Formal pilot data-handling documentation and exit preparation are separate from prototype acceptance. |

## **Checks for live demonstration and test operations**

| Requirement | Concrete exercise |
| :---- | :---- |
| **DEMO 01** | Inspect the live origin, actions and state during rehearsal; compare fixture evidence labels and reject any substituted live-site proof. |
| **DEMO 02** | Repeat review-only preparation without payment; separately demonstrate actual user-tapped payments with verified outcomes. Follow TXN 01–02 for outcome uncertainty and approved retries. |
| **TEST 01** | From a rehearsal log containing successful runs and safe stops, calculate each rate separately; confirm safe stops do not inflate completion. |
| **TEST 02** | Check rehearsal plan: a nonfinancial observation is not reported as independent senior bill-payment validation. |
| **TEST 03** | Switch owners using TEST 03 identity isolation and TEST 04/GATE 07 rehearsal procedures; verify prior identity is absent and unresolved evidence retained. Inspect exploratory logs for site-specific handling without sensitive identifiers. |
| **TEST 04** | Check actual account state after owner preparation; rehearse the explanation against the implemented data path and verify the selected rehearsal procedure per TEST 04 and GATE 07\. |

# **Human review and background**

Browser scope note: General-purpose webpage read-aloud is deferred and remains a known pilot question. Spoken task-relevant bill facts, instructions and summaries remain in scope under VOICE 01 and HELP 01–03. Browser design priorities and defaults are BROWSER 02 / DEC 16\.

# **Outcome and pitch framing**

The user outcome is useful help completing a supported digital task and understanding what happened. The prototype demonstrates one supported journey toward broader assistance. The pitch must show approvers useful task execution, clear user control, accurate review and honest handling of a blocked or uncertain task. Discuss actual staff preparation and implemented data boundaries. It does not prove zero financial risk, reduced staff workload, arbitrary-site coverage or validated independent senior use. Formal pilot preparation is separate.

Current biller, account rationale and Chrome rationale live in DEC 01–03. Prototype/pilot participant boundaries are TEST 02; pitch preparation is TEST 04\.

# **Priorities and phases**

| Priority | Reusable definition | Test for assignment |
| :---- | :---- | :---- |
| P0 Required | Necessary to achieve the PRD's agreed goal or uphold an essential user control, accuracy, privacy or safety constraint within its declared scope. | Omitting it prevents the intended outcome or violates an essential constraint; there is no acceptable substitute within the agreed scope. |
| P1 Important | Materially improves the intended outcome or experience, but an acceptable simpler alternative or workaround still achieves the goal. | Omitting it has a meaningful cost, but does not prevent the agreed outcome. |
| P2 Enhancement | Adds convenience, polish or secondary value after the required and important behavior is addressed. | Omitting it has limited effect on the core outcome. |

Use these definitions consistently across PRDs, assigning against the stated goal and declared scope. Scope status and phase are separate from priority. An excluded feature is not automatically P1/P2, and priority does not imply a delivery date. Specific rows govern summaries; routine implementation details inherit the parent rule's priority. Keep priority first in requirement tables. Context, examples and open choices are not additional requirements.

| Phase | Goal | Delivery boundary |
| :---- | :---- | :---- |
| Phase 1 Pitch prototype | Demonstrate real website assistance from Home through user-approved payment and verified outcome. | One-week target remains conditional on dependency proof and a revised engineering estimate after the expanded payment scope. One independently operated biller and authorized account: Chase. Real browser launch, verified destination, assisted login, bill reading, voice-driven preparation/correction, memory, guidance and controls. User approves by website tap or explicit voice authorization; verify actual outcome and handle retries under INV 06–07/TXN 01–02. |
| Phase 2 Post-pitch MVP | Complete remaining MVP scope and design depth beyond the one supported Phase 1 journey. | Complete the Phase 2 acceptance columns, designs, supported variations, recovery and validation. Actual provider outcomes must be observed, never fabricated. No new deadline is implied. |

Phase 1 passes its applicable P0 tests and dependency gates; it does not require every Phase 2 test. Phase 2 completes full in-scope P0 rules and acceptance criteria in the declared environment. P1/P2 only enter delivery when explicitly selected. Apply SCOPE 01–02 to both phases. Priorities remain unchanged in this split.

# **Pitch review checklist**

These are human review lenses and phase-planning checks, not additional agent behavior definitions. IDs remain stable; UI 01–03 stay in the behavior reference.

| Priority | Review ID | Review lens | Phase 1 review | Phase 2 review |
| :---- | :---- | :---- | :---- | :---- |
| P0 | **SEN 01** | Understand the current situation. Senior experience verification lens for RESP 03; CTX 01; it creates no second behavior definition. | A short current-step and turn indicator; answer where the user is in the selected task. | Show a plain current step and whose turn it is; answer “Where are we?” without restarting. |
| P0 | **SEN 02** | Avoid memorizing instructions. Senior experience verification lens for HELP 04; CTX 01; it creates no second behavior definition. | Retain choices and do the supported task step by step, with one question. | Do routine work one meaningful step at a time, retain choices and ask one question when input is needed. |
| P0 | **SEN 03** | Have thinking time. Senior experience verification lens for VOICE 03; INV 02; it creates no second behavior definition. | Allow hesitation; no silent approval. Clearly stop or explain an unsupported timeout. | Allow hesitation without treating silence as agreement. Explain website timeouts separately. |
| P0 | **SEN 04** | Correct without starting over. Senior experience verification lens for HELP 03; U03; it creates no second behavior definition. | Correct one identified value by voice and continue. | “The other account” or “That's my old address” triggers a specific clarification or correction. |
| P0 | **SEN 05** | Stay in control. Senior experience verification lens for HELP 05; VOICE 01–03; it creates no second behavior definition. | Visible and spoken Stop, basic Repeat, correction and manual takeover in the demo. | Visible Stop, Repeat and manual takeover; voice equivalents while listening. Accept more explanation or less narration. |
| P0 | **SEN 06** | Know what happened. Senior experience verification lens for HELP 08; RESP 05; it creates no second behavior definition. | Clearly distinguish preparation, submission, confirmed outcome and uncertainty. | Distinguish preparing, submitted, pending, confirmed, declined and unknown. Reassurance follows evidence. |
| P0 | **UI 04** | Phase implementation depth. Phase 1 uses minimal working versions of the five surfaces and shared message, question, review and outcome components. Phase 2 completes the detailed designs and reusable current-step, explanation, saved-details, waiting and recovery states. Keep one shared requirement list, not duplicate phase-specific product specifications. A second task walkthrough tests generality; no extra working integration is added without a scope decision. | Minimal working surfaces and shared message/question/review/outcome components. | Complete detailed reusable step/explanation/saved-details/waiting/recovery designs; no second integration is implied by a second walkthrough. |

UI 04 exercise: Verify minimal shared components in Phase 1; verify defined reusable explanations, saved-details, waiting and recovery designs in Phase 2\.

# **Decisions & Findings**

[MVP overview](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.m7nd89196yrs)  •  [Approval brief](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.9rpzqhdl0813)  •  [Build plan](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.d2ut7wh5gnvs)  •  [Requirements](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.pe3699fr0llm)  •  [Decisions](https://docs.google.com/document/d/1l6O9s8P5jtzoisotUgyMbcRP-btrN0LbgMLxHV1PBd4/edit?tab=t.a9e6k2hfg7yn)

Human-maintained. Camilla owns this PRD, product/design decisions and updates to canonical requirements. Shaw adds implementation findings for Camilla to decide. Build agents do not edit this log or silently change requirements; they report findings to Shaw. 

# **Maintenance**

**DEC 00 Ownership:** Camilla owns scope, priorities, design, product acceptance and pitch preparation/delivery. Shaw owns engineering, custom Chromium feasibility/integration and technical testing. They jointly decide live readiness. Invariants require Camilla's explicit authorization to change.

Shaw records one line per finding: date, observed mismatch, affected requirement IDs and pending/made status. Camilla decides, updates the affected canonical section and records the resolution here. Until then, INV 00 governs affected work. Avoid sensitive account details. A finding is not a requirement change.

Canonical sync rule: The Grace MVP PRD and its subtabs in this Google Doc form one canonical specification. Camilla records changes here with affected requirement IDs and updates their single authoritative home. The Approval Brief summarizes approved behavior; the former Page remains a navigation pointer only.

# **Decisions and open items**

| Date | ID | Status | Decision or open item | Owner | Affected requirements |
| :---- | :---- | :---- | :---- | :---- | :---- |
| 2026-11-04 | **DEC 01** | Decided | Chase is both build/test and pitch site, using Camilla's credit-card bill. Either Camilla or Shaw may operate their own account. Other own accounts/sites are exploratory under TEST 03, with no pass criteria or automatic scope expansion. | Camilla | DEP 01; DEMO 01–02; TEST 03 |
| 2026-11-04 | **DEC 02** | Decided rationale | Camilla can pay down the balance repeatedly throughout the month, enabling more frequent testing. Phase 1 includes actual approved payments, while preparation-only rehearsals remain repeatable without paying every run. Pre-pitch balance preparation is TEST 04\. | Camilla | TEST 04; DEMO 02 |
| 2026-11-04 | **DEC 03** | Decided | Familiar Chrome appearance/controls reduce the learning curve and avoid defining a new browser interaction model. No pixel-for-pixel replication of every feature. | Camilla | BROWSER 01; MVP 03 |
| 2026-11-04 | **DEC 04** | Decided | Phase 1 now includes user-approved payment by website tap (voice-authorized submission removed by DEC 21), verified outcomes and fresh-approved retries after verified failure. This supersedes the former review-only endpoint. INV 06–07 and TXN 01–02 define the controls. Shaw must revise feasibility and delivery estimates; Phase 2 completes broader scope and design depth. | Camilla | INV 06; DEMO 02; TXN 01–02 |
| 2026-11-04 | **DEC 05** | Open | Can any browser alternative meet real-site access, observation/control, private entry and live operation on the fork? CTO evaluates with evidence. No fallback is approved, required or assumed; custom Chromium remains required unless scope explicitly changes. | Shaw / CTO | ENG 01; DEP 01–04 |
| 2026-11-05 | **DEC 06** | Device/density confirmed; integration open | Selected device: Lenovo Idea Tab 11-inch; reported hardware resolution 2560 × 1600 px and physical pixel density 274 PPI. Shaw reports on November 5, 2026 at 2:35 PM that device HA2JZVTQ uses Android physical density 320 dpi with no override. Nominal landscape size is 1280 × 800 dp (2 px per dp); physical PPI is not the Android layout density. Shaw still measures usable app/browser viewport, system insets, font/display scaling and keyboard effects under DEP 02\. Android version, browser build, observation/control approach and inference services remain to be confirmed. | Shaw | ENG 01; DATA 01; ANDROID 01–10 |
| 2026-11-04 | **DEC 07** | Open | Camilla owns delivery and design approval of the four enlarged-text browser-shell frames: Grace closed, docked, keyboard open and paused after manual navigation. Remaining work includes shared message/review components, speech settings and measured latency budget with Shaw. Drafted frames are not approved designs or evidence of on-device usability; DEP 02 validates actual Chase behavior. Browser reference states/defaults remain BROWSER 01 and DEC 16\. Camilla has selected the Soft Figtree browser direction for Phase 1; exact geometry remains subject to DEP 02\. Design Principle 7 is titled “Label by risk, not by habit”; its exact definition/examples must be confirmed against the Claude design system before treating the title as an implementable rule. Standalone “Grace Browser · Phase 1” is reported created in Claude; its link and the Grace Design System's link are recorded in DEC 20, and engineering builds from bothdirect link and engineering access remain to be confirmed. | Camilla — design deliverable and approval; Shaw — hardware/integration evidence | MVP 06; UI 01–04; VOICE 01–05; INT 01–15 |
| 2026-11-04 | **DEC 08** | Push flow approved; technical proof pending | One manual Chase login on the fork succeeded with push approval in the Chase app on Shaw's separate phone, reported November 5, 2026\. Approved assisted behavior is canonical in HELP 12: explain phone approval, wait for the user's private action and verify the resulting browser/account state. This does not prove Grace-assisted login or repeated reliability. Product/account matching, observed balance/persistence branches and private-entry implementation remain subject to Shaw's DEP 01–02 evidence and Camilla's decisions. Manual code entry remains supported; other unimplemented challenges may block honestly under U02. Confirm the DATA 01 private-entry method and MEM 01/04 identifier; service provisioning is separate. | Shaw with Camilla | HELP 12; U02; DATA 01; ENG 03; MEM 04 |
| 2026-11-04 | **DEC 09** | Awaiting Shaw | Browser proof date: not supplied. Shaw supplies and records the date; actual scheduling follows that commitment and observed integration results. One week remains an ambition, not a confirmed commitment. DEC 09 is a missing schedule commitment, not a work gate: DEP 01 proceeds manually now. DEP 01–03 proofs gate their downstream integration, not manual investigation. DEC 11 gates agent build tasks only; DEC 10 governs pitch readiness. The multi-day login baseline follows DEP 01\. | Shaw | DEP 01–04 |
| 2026-11-04 | **DEC 10** | Open this week | Agree the successful-preparation and end-to-end payment completion rate floors and representative rehearsal conditions before booking a pitch; also confirm pitch date/duration. Three passes are a smoke check, not the readiness floor. Additional acceptance: end-of-turn silence threshold is engineering-configurable, with no settings UI required; verify a 2-second within-utterance pause is not cut off. This is a minimum test, not proof of comfortable senior turn-taking. Show visible working feedback within 1 second of entering thinking or acting, independent of response completion. No eight-minute demo limit is assumed. | Camilla and Shaw | TEST 01; GATE 01, 09 |
| 2026-11-04 | **DEC 11** | Agent-build blocker — before first agent task | Shaw runs the single-requirement-ID load test against the canonical Google Doc through the connector and records its result and date here. Until confirmed, no agent build tasks start. This gate applies only to agent build tasks: DEP 01 proceeds manually now, and manual investigation or document review can continue. DEP 01–03 proofs gate downstream integration, not manual work. DEC 09 records the missing schedule commitment; DEC 10 governs pitch readiness. | Shaw | INV 00; BUILD 01–11 |
| 2026-11-04 | **DEC 12** | Superseded by DEC 13 | Split v0.11 into five linked layers. No product behavior deliberately dropped. Repeated summaries become links to canonical rules; the cover's migration map records all source destinations. | Camilla | Entire document set |
| 2026-11-04 | **DEC 13** | Decided | Consolidate the five layers into this one PRD. Shaw reads sections 1–3 and loads section 4 by requirement ID. Existing behavior, checks and DEC 11 blocker are retained. SEN 01–06 and UI 04 remain human review items in section 5\. | Camilla | Entire PRD |
| 2026-11-05 | **DEC 14** | Requirements added | Reconcile prior SUR/TURN/HLP designs into INT 01–15. Preserve entry, panel/full-chat transitions, Close/pause and explicit resume; add draft/reading continuity. The original persistent End task proposal is superseded by the revised INT 07; no such button is required. P1 guidance/keyboard refinements are not Phase 1 gates. Current MVP voice, privacy and scope supersede older connector, dictation and per-click-consent assumptions. Visual frames still need a design comparison. | Camilla; Shaw verifies implementation | BUILD 07; INT 01–15; HELP 05, 09; UI 01–03 |
| 2026-11-05 | **DEC 15** | Applied as revised | Clarify selected-path manual verification codes, canonical voice state map, approved biller-specific sign-in identifiers and one valid complete payment proposal. Narrow Phase 1 Chrome comparison, permission recovery and revocation demonstrations; retain honest stops. Add DEC 10 timing tests, actionable DEC 11 check and never-silent controls. DEP 01/independent non-agent work can proceed; the login/voice/memory definitions precede BUILD 04/07 integration, and DEC 11 gates all agent build tasks. | Camilla; Shaw implements and records evidence | HELP 12; U02 Phase 1; VOICE 01; INT 09; JOURNEY 07; MEM 01/04; DEC 08/10/11; BUILD 01/03/07; BROWSER 01; ANDROID 03/04; ENG 03; UI 02 |
| 2026-11-05 | **DEC 16** | Phase 1 browser decisions; engineering proofs open | Phase 1 custom browser uses Soft Figtree under BROWSER 01–02. Hidden: browser menu, bookmarks, history UI (Chromium's history page only; the new-tab page's Recent websites, with Remove and Clear history, stay in scope under DEC 20), downloads UI, find-in-page, desktop-site control, Google sign-in, sync, Chrome password manager and incognito. Hiding the menu must preserve Chromium security warnings and access to required site-permission controls; do not bypass Safe Browsing or certificate checks. No new implementation of the hidden optional features is required. Remove browser Home and the separate Home screen button. Provide labelled Back and Forward, and Close browser as an icon-only × with the accessible name "Close browser" (2026-11-06, Camilla; Grace's Close matches it; test with seniors that the two × marks are told apart by position); device-wide Home/navigation remains open under ANDROID 01, not inferred from designs. Close browser closes all tabs and exits to the Home screen whether or not Grace is visible; the next open starts with one new tab (2026-11-09, Camilla, revised; no confirmation step for now). Home in the system rail hides the browser without changing its state, so tabs and the open page return exactly as left; Grace-visible closing also follows INT 06\. Closing the last tab opens a blank tab, not browser exit. Tabs have no product-defined fixed count cap and are never closed automatically. Preserve the approved visual tab design and overflow presentation. Recency determines visibility; opening order determines position. New tabs append in opening order, which never changes when tabs are selected. Determine visible capacity from available browser width and readable tab sizes, accounting for the overflow control, rather than a fixed tab count. Keep the selected tab visible. When selecting a hidden tab at capacity, hide only the least recently used other visible tab needed to make room; do not close it. Display the remaining visible tabs in opening order, with the overflow count reflecting all hidden tabs. Example: with six tabs and room for three, selecting tab 4 from visible 1/2/3 hides tab 1 if it is least recently used, showing 2/3/4 plus three hidden tabs; if tab 2 is least recently used, show 1/3/4 instead. Overflow entries also retain opening order. When browser width shrinks, including Grace docking, hide least recently used non-selected visible tabs first until the strip fits; the selected tab remains visible. Do not introduce a sliding consecutive group, recency-based reordering or automatic recentering. Other visual behavior is unchanged. Use standard browser loading indicators. Address-entry placeholder: “Search or type a website”; provide labelled Go. Search engine for non-address input, handling of website-opened tabs, restoration after Close/restart and gesture conflicts require Shaw's evidence/decision. Retain tab state without claiming unsent values, authentication or outcomes survive; reobserve before Grace acts. Keep UI 03 touch/contrast requirements and test actual zoom/minimum-font settings with Chase. Nonessential overlays may be dismissed when obvious; cookie consent remains the user's choice; Grace never starts site chat; blocking overlays follow U07. Task-relevant speech is in scope; general webpage read-aloud is deferred. This expands Phase 1 shell work and needs a revised estimate. DEC 20 additions (2026-11-06): Go and the keyboard's Enter both open what was typed; Go is never disabled and, with nothing typed, says “Type a website first, then tap Go.” While an address is being typed, the tab strip and toolbar keep their full size; the keyboard shrinks only the website area. Selecting a tab shows the page it retained immediately, with no reload, fade, progress line or tab spinner unless a load actually starts. New-tab page with no history: “You’re ready to browse the internet.” and “Type a website in the address bar above.” With history: “Recent websites” cards, at most two rows of as many as fit the available width, each with Remove; Clear history asks once. Pressing a tab draws no box of its own, and a long press on the tab strip or a browser control never selects text or opens Copy/Share. Visual rules (one 12 px radius, square icon-only buttons, one pressed state, one centre line across the tab strip) live in the Grace Design System's Browser section. Look addition (2026-11-06, Camilla): the v4 glass look is always on, with or without Grace: the browser is a frosted window inside Grace's gradient frame, and websites and content keep solid fills. The toolbar is compact, 72 dp high, with 72 × 56 Back/Forward/Reload tiles labelled at 16 px. Shaw checks blur performance and legibility over busy pages on the device. Page-zoom addition (2026-11-06, Camilla): page zoom is a Phase 1 exception to the hidden browser menu. A visible browser control makes the current website's text and images larger or smaller; it never restyles the site and doesn't change the size of the browser chrome or Grace. Built and verified in Phase 1, excluded from the pitch and its gates. Open: the control's placement and design, the available levels, and whether the level is remembered per site (Camilla); Shaw confirms the fork supports page zoom. | Camilla confirms design; Shaw verifies on-device layout/security behavior | BROWSER 01–02; INT 06, 11, 13; CTX 01; UI 01, 03; INV 01, 05; U07; ANDROID 01 |
| 2026-11-05 | **DEC 17** | Applied | Update the current header, separate bill reading (JOURNEY 06\) from payment choice (JOURNEY 07), narrow DEC 07, reference canonical browser rules from MVP 03/GATE 08 and label the ID map historical. Closing the browser while Grace is visible (destination superseded 2026-11-09 by DEC 20: now the Home screen, with the conversation persisting) stops browser actions and actual task/submission status is preserved under INT 06\. Grace's own Close remains hide-and-pause under INT 04\. | Camilla; Shaw implements and tests | INT 03–07; VOICE 01; JOURNEY 06–07; DEC 07; MVP 03; GATE 08; BROWSER 01–02; DEC 16 |
| 2026-11-05 | **DEC 18** | Applied | Unusable-speech retry lives in VOICE 01, separately from U03 ambiguity: one repeat, then mic off with Type/existing Talk; no new retry control. Type stops listening and typed exchanges stay mic-off. HELP 03 tests whole-utterance compound corrections, rejecting the old yes-triggered plan. Phase 1 selects existing native three-button navigation; labeled navigation is Phase 2\. DEP 01 records actual Chase challenges/product/balance/persistence states and idle timeout before branch decisions; DEP 02 records observed routes/controls without requiring both. Historical navigation choice in this entry is superseded by current ANDROID 01 and DEC 16; actual device navigation remains to be confirmed. | Camilla; Shaw implements and records dependency evidence | VOICE 01; HELP 03; INT 08/10; U03 unchanged; ANDROID 01; DEC 08/16; DEP 01–02 |
| 2026-11-05 | **DEC 19** | Applied | Separate exchange/mic, typed-mode and unusable-speech rules into VOICE 01/04/05 and route their tests/index references. Add VOICE 02 dependency for HELP 03 compound-answer interruption tests. Distinguish resume rehearsals from signed-out fresh counted resets without an End task button. DEP 01 findings belong to Shaw with dated observed/unverified evidence; DEC 08 is the resulting support decision. Camilla owns enlarged-text shell frames; INT 06 keeps browser-close-to-chat while ANDROID 01 owns device Home. Proof date is a schedule commitment, not a blanket work gate. | Camilla; Shaw supplies dependency evidence | BUILD 06/07; VOICE 01–05; HELP 03; INT 06/08–10; ANDROID 01; TEST 04; GATE 07; DEP 01; DEC 07/08 |
| 2026-11-06 | **DEC 20** | Decided | Browser shell fixes after the first Soft Figtree build, written into DEC 16, MVP 06 and BROWSER 02: labelled Go beside the address field while typing; the tab strip and toolbar keep their size while typing; selecting a tab shows its retained page without reload or fade; the new-tab empty state and up to two rows of Recent websites; no text selection on browser controls. DEC 16's hidden “history UI” means Chromium's history page; the new-tab page's Recent websites stay in scope. Design sources: Grace Browser · Phase 1 canvas (https\://claude.ai/artifact/CjtAMZf8BZj1k7ui6myz4U) and the Grace Design System, Browser section (https\://claude.ai/artifact/6YnKRPozutLq3ajp5YtmJk). Close browser decided 2026-11-09 (Camilla, revised the same day): Close browser closes all tabs and goes to the Home screen whether or not Grace is visible, while Home in the system rail hides the browser with its state unchanged; Grace's conversation persists unchanged and her browser actions stop (INT 06). This replaces the full-screen-Grace destination in DEC 17\. | Camilla; Shaw verifies on device | DEC 16; BROWSER 01–02; MVP 06; INT 06; DEC 07; DEC 17 |
| 2026-11-30 | **DEC 21** | Decided | Only the user taps the website's payment button in Phase 1. Grace reads back the amount, date and funding account, gets explicit approval, then points at the button and waits; she never submits, even when asked by voice. This removes voice-authorized submission from DEC 04, INV 06, JOURNEY 10, TXN 01–02 and DEMO 02 and matches the prototype ("Grace points; she never taps for you"). Whether Grace may submit on request is an open go-to-market question, outside Phase 1. | Camilla | DEC 04; INV 06; JOURNEY 09–10; HELP 07; TXN 01–02; DEMO 02; GATE 03; VOICE 01 |

# **Findings queue**

| Date | Finding | Requirement IDs | Status and decision |
| :---- | :---- | :---- | :---- |
| 2026-11-05 | Reported evidence: (1) One manual Chase sign-in on the custom Android fork succeeded with push approval in the Chase app on Shaw's mobile phone. (2) At 2:35 PM Shaw reported device HA2JZVTQ physical density 320 dpi, no override. Hardware reported as Lenovo Idea Tab 11-inch, 2560 × 1600 px, 274 PPI. | DEP 01–02; DEC 06/08; HELP 12; U02; DATA 01 | Manual baseline observed once; repeated signed-out logins, session observations and review path remain unverified. Phone-approval assistance is approved in HELP 12 but not technically proven. Density confirmed; nominal landscape 1280 × 800 dp. Usable viewport/insets/keyboard and private-entry exclusion await Shaw's DEP 02 proof. |
| 2026-11-06 | The Soft Figtree shell built so far (gracefultechnology/grace PR \#315, merged 2026-11-06) is Grace's in-app browser: the desktop preview and the Android WebView fallback. On a production device with the trusted Chromium installed, websites open in the separate Chromium app, whose tab strip and toolbar do not yet have these changes. Evidence so far: desktop browser tests and an emulator fixture build without the agent or voice; hosted CI did not run. | MVP 03; BROWSER 01–02; GATE 08; DEP 02; DEC 16, 20 | Open. Shaw brings the custom Chromium shell to DEC 16 and DEC 20 and records on-device evidence on the Lenovo tablet. Until then, BROWSER 01 on-device acceptance and GATE 08 remain unproven. |

# **Historical references**

# **Requirement ID map — v0.11 migration only**

| Requirement ID | Source section in v0.11 | Destination layer |
| :---- | :---- | :---- |
| **INV 01** | Shared invariants | Invariants |
| **INV 02** | Shared invariants | Invariants |
| **INV 03** | Shared invariants | Invariants |
| **INV 04** | Shared invariants | Invariants |
| **INV 05** | Shared invariants | Invariants |
| **INV 06** | Shared invariants | Invariants |
| **INV 07** | Shared invariants | Invariants |
| **INV 08** | Shared invariants | Invariants |
| **INV 09** | Shared invariants | Invariants |
| **JOURNEY 01** | Bill payment happy path | Requirements reference |
| **JOURNEY 02** | Bill payment happy path | Requirements reference |
| **JOURNEY 03** | Bill payment happy path | Requirements reference |
| **JOURNEY 04** | Bill payment happy path | Requirements reference |
| **JOURNEY 05** | Bill payment happy path | Requirements reference |
| **JOURNEY 06** | Bill payment happy path | Requirements reference |
| **JOURNEY 07** | Bill payment happy path | Requirements reference |
| **JOURNEY 08** | Bill payment happy path | Requirements reference |
| **JOURNEY 09** | Bill payment happy path | Requirements reference |
| **JOURNEY 10** | Bill payment happy path | Requirements reference |
| **JOURNEY 11** | Bill payment happy path | Requirements reference |
| **U01** | Bill payment unhappy paths | Requirements reference |
| **U02** | Bill payment unhappy paths | Requirements reference |
| **U03** | Bill payment unhappy paths | Requirements reference |
| **U04** | Bill payment unhappy paths | Requirements reference |
| **U05** | Bill payment unhappy paths | Requirements reference |
| **U06** | Bill payment unhappy paths | Requirements reference |
| **U07** | Bill payment unhappy paths | Requirements reference |
| **U08** | Bill payment unhappy paths | Requirements reference |
| **U09** | Bill payment unhappy paths | Requirements reference |
| **U10** | Bill payment unhappy paths | Requirements reference |
| **U11** | Bill payment unhappy paths | Requirements reference |
| **U12** | Bill payment unhappy paths | Requirements reference |
| **MVP 01** | Core surfaces and acceptance criteria | Requirements reference |
| **MVP 02** | Core surfaces and acceptance criteria | Requirements reference |
| **MVP 03** | Core surfaces and acceptance criteria | Requirements reference |
| **MVP 04** | Core surfaces and acceptance criteria | Requirements reference |
| **MVP 05** | Core surfaces and acceptance criteria | Requirements reference |
| **MVP 06** | Core surfaces and acceptance criteria | Requirements reference |
| **HELP 01** | Assistance behavior | Requirements reference |
| **HELP 02** | Assistance behavior | Requirements reference |
| **HELP 03** | Assistance behavior | Requirements reference |
| **HELP 04** | Assistance behavior | Requirements reference |
| **HELP 05** | Assistance behavior | Requirements reference |
| **HELP 06** | Assistance behavior | Requirements reference |
| **HELP 07** | Assistance behavior | Requirements reference |
| **HELP 08** | Assistance behavior | Requirements reference |
| **HELP 09** | Assistance behavior | Requirements reference |
| **HELP 10** | Assistance behavior | Requirements reference |
| **HELP 11** | Assistance behavior | Requirements reference |
| **HELP 12** | Assistance behavior | Requirements reference |
| **RESP 01** | Response tone and format | Requirements reference |
| **RESP 02** | Response tone and format | Requirements reference |
| **RESP 03** | Response tone and format | Requirements reference |
| **RESP 04** | Response tone and format | Requirements reference |
| **RESP 05** | Response tone and format | Requirements reference |
| **RESP 06** | Response tone and format | Requirements reference |
| **SEN 01** | Senior experience acceptance | Human cover pitch review checklist |
| **SEN 02** | Senior experience acceptance | Human cover pitch review checklist |
| **SEN 03** | Senior experience acceptance | Human cover pitch review checklist |
| **SEN 04** | Senior experience acceptance | Human cover pitch review checklist |
| **SEN 05** | Senior experience acceptance | Human cover pitch review checklist |
| **SEN 06** | Senior experience acceptance | Human cover pitch review checklist |
| **ANDROID 01** | Additional Android surfaces | Requirements reference |
| **ANDROID 02** | Additional Android surfaces | Requirements reference |
| **ANDROID 03** | Additional Android surfaces | Requirements reference |
| **ANDROID 04** | Additional Android surfaces | Requirements reference |
| **ANDROID 05** | Additional Android surfaces | Requirements reference |
| **ANDROID 06** | Additional Android surfaces | Requirements reference |
| **ANDROID 07** | Additional Android surfaces | Requirements reference |
| **ANDROID 08** | Additional Android surfaces | Requirements reference |
| **ANDROID 09** | Additional Android surfaces | Requirements reference |
| **GATE 01** | Phase acceptance gates | Requirements reference |
| **GATE 02** | Phase acceptance gates | Requirements reference |
| **GATE 03** | Phase acceptance gates | Requirements reference |
| **GATE 04** | Phase acceptance gates | Requirements reference |
| **GATE 05** | Phase acceptance gates | Requirements reference |
| **GATE 06** | Phase acceptance gates | Requirements reference |
| **GATE 07** | Phase acceptance gates | Requirements reference |
| **GATE 08** | Phase acceptance gates | Requirements reference |
| **GATE 09** | Phase acceptance gates | Requirements reference |
| **BROWSER 01** | Core surfaces and acceptance criteria | Requirements reference |
| **VOICE 01** | Assistance behavior | Requirements reference |
| **VOICE 02** | Assistance behavior | Requirements reference |
| **VOICE 03** | Assistance behavior | Requirements reference |
| **UI 01** | Assistance behavior | Requirements reference |
| **UI 02** | Response tone and format | Requirements reference |
| **UI 03** | Senior experience acceptance | Requirements reference |
| **ANDROID 10** | Additional Android surfaces | Requirements reference |
| **ENG 01** | Engineering and data boundaries | Requirements reference |
| **ENG 02** | Engineering and data boundaries | Requirements reference |
| **ENG 03** | Engineering and data boundaries | Requirements reference |
| CTX 01 | Engineering and data boundaries | Requirements reference |
| **MEM 01** | Engineering and data boundaries | Requirements reference |
| **MEM 02** | Engineering and data boundaries | Requirements reference |
| **MEM 03** | Engineering and data boundaries | Requirements reference |
| **MEM 04** | Engineering and data boundaries | Requirements reference |
| **ENG 04** | Engineering and data boundaries | Requirements reference |
| **ENG 05** | Engineering and data boundaries | Requirements reference |
| **TXN 01** | Engineering and data boundaries | Requirements reference |
| **TXN 02** | Engineering and data boundaries | Requirements reference |
| **DATA 01** | Engineering and data boundaries | Requirements reference |
| **UI 04** | Open decisions and next design work | Human cover pitch review checklist |
| **DEMO 01** | Scope | Requirements reference |
| **DEMO 02** | Scope | Requirements reference |
| **TEST 01** | Phase acceptance gates | Requirements reference |
| **TEST 02** | Problem and intended outcome | Requirements reference |
| **TEST 03** | Problem and intended outcome | Requirements reference |
| **TEST 04** | Phase acceptance gates | Requirements reference |

# **Source references**

| Existing document | Relevant direction | Treatment in this MVP |
| :---- | :---- | :---- |
| Grace Product Vision including the On screen helper PRD | AOSP fork, custom launcher and Chromium; conversation and browser assistance; one task; speech, interruption and recovery. Its previous MVP includes onboarding, Google connection and a connected bill payment example. | Retain the core helper and device architecture. Replace the old MVP entry requirements with the smaller scope below. |
| Grace Product Strategy Dev including Product requirements | Broad capability requirements for understanding intent and screens, guidance, authorized action, verification and recovery. Earlier proposed journeys include email attachments and online forms. | Use as a capability reference. Connector retrieval, broad app support and attachment workflows are not automatic MVP requirements. |
| Grace Relationship Agent PRD | Relationship intentions, reminders and follow through in a mobile product. | Separate product direction; exclude its feeds, contacts, reminders and relationship workflows. |
| Alpha Compute and elizaOS Pilot Definition of Done | Earlier device, voice, hosting and engineering delivery requirements, with unresolved hardware and backend notes. | Engineering dependency reference. Reconcile the selected hardware and delivery commitments separately; this PRD does not amend those commitments. |

Original source documents remain unchanged. Current user-approved scope and this PRD govern wherever older source requirements differ. The walkthroughs specify expected behavior; they are not test results or proof of technical feasibility or senior usability.

