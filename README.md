# Fortune Portfolio

A personal portfolio website built to display web development and design projects. The application is built with Angular and Firebase, functioning as a content management system for project data and media.

---

🔗 Live Project
fortune-portfolio-b56b3.web.app

## Search and AI discovery

Production crawler files are served from the site root:

- Sitemap for Google Search Console and Bing Webmaster Tools:
  `https://fortune-portfolio-b56b3.web.app/sitemap.xml`
- `robots.txt` allows public-page crawling, explicitly allows `OAI-SearchBot`,
  and does not specify a `GPTBot` rule. Leaving GPTBot unspecified is **not**
  an explicit AI-training opt-out.
- `llms.txt` is an emerging discovery convention; crawler support and
  interpretation are not guaranteed.

The production build queries the public Firestore `published == true` project
query and writes sitemap and llms files into the Hosting output. It does not
use administrator credentials or write to Firestore. Submit the sitemap URL
manually in Search Console and Bing Webmaster Tools after independently
verifying site ownership; this repository does not perform submissions.

The app is currently a client-rendered Angular SPA. Route-aware metadata and
JSON-LD are set after JavaScript runs, so crawlers that do not render the app
may see only the generic document head. Static crawler files and sitemap
improve discovery, but do not prerender project detail HTML.

---

## 🛠 Tech Stack

| Category | Technology |
| --- | --- |
| **Framework** | Angular |
| **Languages** | TypeScript, JavaScript, HTML5, CSS3 |
| **Backend/Hosting** | Firebase Firestore (NoSQL) |
| **Media Hosting** | Firebase Storage |
| **Authentication** | Firebase Auth |

---

## ✨ Key Features

### 🖥️ User Interface & Design

* **Minimalist Aesthetic:** A clean, responsive layout that prioritizes readability and content structure.
* **Intuitive Navigation:** Designed with predictable interactions to reduce user friction.
* **Fully Responsive:** Optimized for a seamless experience across mobile, tablet, and desktop devices.

### 📁 Project Management (CMS)

* **CRUD Operations:** Directly create, edit, and delete projects through integrated forms.
* **Smart Filtering:** Quickly discover relevant work by filtering projects by specific skills or technologies.
* **Deep Dive Views:** Dedicated project pages featuring descriptions, tech stacks, media galleries (images/videos), and live links.

### 🔗 Connectivity

* **Professional Integration:** One-click access to GitHub, LinkedIn, and a personal blog.
* **Dynamic Updates:** Content can be updated in real-time without redeploying the codebase.

---

## 💬 Feedback & Contact

I’m always open to feedback or discussing potential collaborations. If you have any questions or just want to say hi, feel free to reach out via:

* **LinkedIn:** www.linkedin.com/in/fortune-mlilo

## Firestore rules tests

Run `npm run test:rules` with a compatible Java runtime available on `PATH`.
The command starts a local Firestore emulator on `127.0.0.1:8188` using a
`demo-` project ID; it does not deploy rules or access production Firestore.
