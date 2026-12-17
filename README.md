# FleetFlow – Fleet and Delivery Management System

## About the Project

FleetFlow is a web application developed using the MERN stack to simplify vehicle, driver, and delivery management.

The application provides a centralized dashboard to monitor fleet activities, manage vehicles and drivers, create deliveries, assign resources, and track vehicle locations through an interactive map.

It also uses real-time communication to receive and display vehicle location updates.

## Features

- User registration and login with JWT authentication.
- Dashboard to monitor fleet activities.
- Add, view, update, and manage vehicles.
- Manage driver details.
- Create and update deliveries.
- Assign drivers and vehicles to deliveries.
- Update delivery status.
- Live vehicle location tracking using Socket.IO.
- Interactive maps using Leaflet and OpenStreetMap.
- MongoDB database integration.
- Protected backend API routes.
- REST API validation and error handling.

## Technologies Used

**Frontend**
- React.js
- JavaScript
- HTML5
- CSS3
- Axios
- React Leaflet
- Leaflet

**Backend**
- Node.js
- Express.js
- Socket.IO
- JSON Web Token (JWT)
- bcryptjs
- express-validator

**Database**
- MongoDB
- Mongoose

**Development Tools**
- Visual Studio Code
- Git
- GitHub
- Postman

## How the Application Works

1. Users register or log in to the application.
2. The dashboard displays fleet information.
3. Users can add and manage vehicles and drivers.
4. Deliveries can be created and assigned to available drivers and vehicles.
5. Delivery statuses can be updated as the delivery progresses.
6. Vehicle location updates are received through Socket.IO.
7. The latest vehicle locations are displayed on an interactive map.

## Project Structure

The FleetFlow application is organized into two main directories.

**1. Client (Frontend)**
- `client/src/` – React application source code.
- `App.jsx` – Main application component.
- `App.css` – Application styling.
- `Login.jsx` – Login and registration interface.
- `index.css` – Global styles.
- `main.jsx` – React application entry point.
- `package.json` – Frontend dependencies and scripts.

**2. Server (Backend)**
- `server/middleware/` – Authentication middleware.
- `server/models/` – MongoDB data models.
- `server/routes/` – REST API routes.
- `server.js` – Express server and Socket.IO configuration.
- `.env.example` – Example environment configuration.
- `package.json` – Backend dependencies and scripts.

**3. Root Files**
- `.gitignore` – Excludes sensitive and unnecessary files from Git.
- `README.md` – Project documentation.
- `screenshots/` – Application screenshots.

## Installation and Setup

### Prerequisites

- Node.js and npm
- MongoDB database
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/bikkannagarisathvika/FleetFlow.git
cd FleetFlow
```

### 2. Install Frontend Dependencies

```bash
cd client
npm install
```

### 3. Install Backend Dependencies

Open another terminal:

```bash
cd FleetFlow/server
npm install
```

### 4. Configure Environment Variables

Create a `.env` file inside the `server` directory.

Add the following configuration with your own values:

```env
PORT=5000
CLIENT_URL=http://localhost:5173
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_long_random_secret
```

Do not upload your actual `.env` file or credentials to GitHub.

### 5. Start the Backend

From the `server` directory:

```bash
npm run dev
```

The backend server runs at:

`http://localhost:5000`

### 6. Start the Frontend

From the `client` directory, open another terminal:

```bash
npm run dev
```

Open the application at:

`http://localhost:5173`

## Validation

I reviewed the changes and ran the following checks during development:

- `npm --prefix server test` — 10 tests passed.
- `npm --prefix client run lint` — passed.
- `npm --prefix client run build` — passed. Vite reports an advisory that a generated JavaScript chunk exceeds 500 kB.

These automated checks do not mean that every application workflow was manually tested.

## Screenshots and Demo

### Dashboard

![FleetFlow Dashboard](screenshots/dashboard.png)

### Vehicle Management

![Vehicle Management](screenshots/vehicles.png)

### Driver Management

![Driver Management](screenshots/drivers.png)

### Delivery Management

![Delivery Management](screenshots/deliveries.png)

### Live Vehicle Tracking

![Live Vehicle Tracking](screenshots/live-tracking.png)

## Code0 – AI Development Activities

- Analyzed the MERN project architecture.
- Implemented role-based backend authorization for Admin and Driver.
- Improved Socket.IO authorization and vehicle-location access.
- Added backend authorization tests and login rate limiting.
- Fixed stale user-role synchronization using the protected `/users/me` endpoint.

AI-generated suggestions were reviewed and tested before being used in the application.

## Limitations and Future Improvements

- Integrate real GPS hardware for continuous vehicle tracking.
- Notifications and alerts.
- Advanced fleet analytics and reporting.
- Cloud deployment.




