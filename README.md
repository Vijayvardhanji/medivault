<div align="center">

# 🩺 MediVault

### Your emergency medical ID, one scan away.

Critical medical details for you and your family, readable by any first responder in seconds.
**No login. No app install. No internet required.**

<br />

[**🌐 Live Demo**](https://medivault-roan.vercel.app) &nbsp;·&nbsp; [🐞 Report a Bug](https://github.com/Vijayvardhanji/medivault/issues) &nbsp;·&nbsp; [✨ Request a Feature](https://github.com/Vijayvardhanji/medivault/issues)

<br />

![React](https://img.shields.io/badge/React-Vite-61DAFB?style=for-the-badge&logo=react&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-Serverless-000000?style=for-the-badge&logo=vercel&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=for-the-badge)

</div>

---

## 💡 Why MediVault?

When an accident happens, the first few minutes matter most. Yet the people who reach the scene first usually know nothing about the patient: their **blood group**, **allergies**, **ongoing medication**, or **who to call**. The patient often can't speak, the phone is locked, and the wallet card or medical bracelet was left at home.

**MediVault closes that gap.** Every person gets a QR-based emergency profile that works with any phone camera. Scan it, and the life-saving facts appear instantly. Everything else stays private behind the owner's sign-in.

---

## ✨ Highlights

<table>
<tr>
<td width="50%" valign="top">

### 📴 Works with zero internet
The QR code carries the critical fields as plain text, so any scanner shows them with no signal at all. When the responder is online, the same code also opens the full Emergency Mode.

</td>
<td width="50%" valign="top">

### 🚑 No login for responders
A read-only public view shows only what a responder needs: blood group, allergies, conditions, medications and an emergency contact.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 👨‍👩‍👧 One account, whole family
Create separate emergency profiles for yourself and each family member, each with its own QR code.

</td>
<td width="50%" valign="top">

### 🤖 AI report summaries
Upload a medical report and get a plain-language summary. It is generated on the server, so API keys never reach the browser.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🔐 Secure by design
JWT-based authentication and a MongoDB backend keep full profile management behind your own sign-in, and your data follows you across devices.

</td>
<td width="50%" valign="top">

### 📱 Installable like an app
A Progressive Web App you can add to the Android or iOS home screen. It launches full screen with its own icon and needs no app store.

</td>
</tr>
</table>

### 🆘 Emergency Mode
When the responder is online, the full view adds **one-tap 112 dialing**, **live location sharing** and **nearby hospitals**.

---

## 🔄 How It Works

```mermaid
flowchart LR
    A[Owner signs up<br/>and adds medical details] --> B[Optional: upload report<br/>for AI summary]
    B --> C[Get a QR code<br/>for each profile]
    C --> D[Keep it on phone,<br/>print it, or stick it on a helmet]
    D --> E{Responder scans<br/>with any camera}
    E -->|Offline| F[Critical info shown<br/>as plain text]
    E -->|Online| G[Full Emergency Mode:<br/>call 112, location, hospitals]
```

---

## 🧰 Tech Stack

| Layer | Technology | Role |
| --- | --- | --- |
| **Frontend** | React + Vite | Fast, responsive single-page app |
| **Backend** | Vercel Serverless Functions | API routes without managing servers |
| **Database** | MongoDB Atlas | Accounts and family profiles |
| **Auth** | JSON Web Tokens (JWT) | Stateless, secure sign-in |
| **AI** | Generative AI API | Plain-language report summaries |
| **Mobile** | PWA (manifest + service worker) | Installable, app-like experience |

---

## 🛡️ Privacy and Security

Medical data is sensitive, so MediVault follows a few simple rules:

- **Minimum exposure.** The public responder view shows only the essential emergency fields.
- **Authenticated management.** Editing profiles and viewing full records requires sign-in.
- **Server-side secrets.** The database URI, JWT secret and AI key live in server environment variables, never in the browser.
- **Transparent trade-off.** The QR code holds emergency essentials in plain text so it works offline. Treat a printed QR like a medical ID card.

> [!NOTE]
> MediVault is a prototype built for a hackathon. It is **not a certified medical device** and should not be your only source of medical information.

---

## 🗺️ Roadmap

**Next up**
- [ ] Rate limiting and access control for the AI summary endpoint
- [ ] Revocable and regenerable QR tokens
- [ ] Refactor `App.jsx` into reusable components

**Planned**
- [ ] Multi-language support (Hindi and regional languages)
- [ ] Notify the emergency contact when a profile is scanned
- [ ] Automated tests and CI pipeline

---

## 🤝 Contributing

Contributions, issues and feature ideas are welcome.

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/your-idea`)
3. Commit your changes and push the branch
4. Open a pull request

---

## 👤 Author

**Vijay Vardhan Jaiswal**
💻 *Backend Developer · Building secure, scalable APIs and real-world products*

[![GitHub](https://img.shields.io/badge/GitHub-Vijayvardhanji-181717?style=flat&logo=github)](https://github.com/Vijayvardhanji)

---

<div align="center">

*Built so the right information reaches the right person at the right moment.*

⭐ If you find this project useful, consider giving it a star.

</div>
