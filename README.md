# FleetFlow – Fleet and Delivery Management System

## About the Project

FleetFlow is a web application developed using the MERN stack to simplify vehicle, driver, and delivery management.

The application provides a centralized dashboard to monitor fleet activities, manage vehicles and drivers, create deliveries, assign resources, and track vehicle locations through an interactive map.

It also uses real-time communication to receive and display vehicle location updates using Socket.IO.

## Features

- User registration and login with JWT authentication.
- Role-based access control for Admin and Driver.
- Dashboard to monitor fleet activities.
- Add, view, update, and manage vehicles.
- Manage driver details.
- Create and update deliveries.
- Assign drivers and vehicles to deliveries.
- Validate vehicle and driver assignments.
- Update delivery status with lifecycle validation.
- Live vehicle location tracking using Socket.IO.
- Socket.IO connection and location-update authorization.
- Interactive maps using Leaflet and OpenStreetMap.
- MongoDB database integration using Mongoose.
- Protected backend API routes.
- REST API validation and error handling.
- Login rate limiting to reduce repeated login attempts.
- Concurrency-safe vehicle and delivery lifecycle updates.

## Technologies Used

### Frontend

- React.js
- JavaScript
- HTML5
- CSS3
- Axios
- React Leaflet
- Leaflet

### Backend

- Node.js
- Express.js
- Socket.IO
- JSON Web Token (JWT)
- bcryptjs
- express-validator

### Database

- MongoDB
- Mongoose

### Development Tools

- Visual Studio Code
- Git
- GitHub
- Postman
- Code0

## How the Application Works

1. Users register or log in to the application.
2. The backend authenticates users using JWT.
3. User roles determine access to permitted features and API operations.
4. The dashboard displays fleet information.
5. Administrators can manage vehicles and drivers.
6. Deliveries can be created and assigned to eligible drivers and vehicles.
7. The backend validates assignments and delivery status transitions.
8. Vehicle location updates are received through authorized Socket.IO connections.
9. The latest vehicle locations are displayed on an interactive map.

## Security and Authorization

FleetFlow includes several backend security and consistency mechanisms:

- JWT-based authentication.
- Database-backed user and role verification.
- Role-based authorization for administrative and driver operations.
- Protected REST API endpoints.
- Socket.IO connection and location-update authorization.
- Revalidation of user permissions during Socket.IO operations.
- Vehicle and driver assignment consistency checks.
- Concurrency-safe vehicle and delivery lifecycle updates.
- Login rate limiting using IP address and normalized account information.
- Validation of delivery status transitions.

Login rate limiting currently uses in-memory storage. Limits reset when the server restarts and are not shared across multiple server instances.

## Project Structure

The FleetFlow application is organized into two main directories.

### 1. Client (Frontend)

- `client/src/` – React application source code.
- `App.jsx` – Main application component.
- `App.css` – Application styling.
- `Login.jsx` – Login and registration interface.
- `index.css` – Global styles.
- `main.jsx` – React application entry point.
- `package.json` – Frontend dependencies and scripts.

### 2. Server (Backend)

- `server/middleware/` – Authentication and authorization middleware.
- `server/models/` – MongoDB data models.
- `server/routes/` – REST API routes.
- `server/server.js` or `server.js` – Backend server and Socket.IO configuration, depending on the repository file location.
- `server/.env.example` – Example environment configuration, if included.
- `package.json` – Backend dependencies and scripts.

### 3. Root Files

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

Open another terminal in the project root:

```bash
cd server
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

## Validation and Testing

The following automated checks were run during development:

| Check                                                       | Result          |
| ----------------------------------------------------------- | --------------- |
| Backend tests (`npm --prefix server test`)                  | 10 tests passed |
| Frontend lint (`npm --prefix client run lint`)              | Passed          |
| Frontend production build (`npm --prefix client run build`) | Passed          |

The production build reports a Vite advisory about a generated JavaScript chunk exceeding 500 kB.

The automated tests cover selected backend authorization and security behavior. They do not represent complete MongoDB concurrency integration testing or live Socket.IO integration testing.

Not every application workflow has been independently verified through manual end-to-end testing.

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

## Code0 – AI Development Experience

Code0 was used as a development assistant during FleetFlow development. The generated suggestions and code changes were reviewed and validated.

### Development Activity 1: MERN Architecture Analysis

- Used Code0 to analyze the React frontend, Express backend, MongoDB integration, JWT authentication, and Socket.IO tracking.
- Reviewed the project structure and understood communication between frontend and backend.

### Development Activity 2: Role-Based Authorization

- Used Code0 to implement role-based access control for Admin and Driver users.
- Reviewed REST API authorization, Socket.IO permissions, and frontend role-based access restrictions.

### Development Activity 3: Security and Data Consistency Improvements

- Used Code0 to improve vehicle and driver assignment consistency.
- Implemented concurrency-safe vehicle and delivery lifecycle updates.
- Added login rate limiting.
- Reviewed the backend implementation and relevant authorization logic.

### Development Activity 4: Testing and Validation

- Used Code0 to create backend authorization tests.
- Independently ran backend tests, frontend linting, and the production build.
- Verified that all 10 backend tests passed and the frontend checks completed successfully.

### Development Activity 5: Frontend Role Synchronization

- Used Code0 to improve user-role synchronization using the protected `/users/me` endpoint.
- Reviewed the frontend session handling and verified that the Admin interface displayed correctly after logging in again.

AI-generated suggestions were reviewed and tested before being incorporated into the application.

## Limitations and Future Improvements

- Integrate real GPS hardware for continuous vehicle tracking.
- Implement a persistent, distributed rate-limiting solution for multiple backend instances.
- Improve notification and alert functionality.
- Add advanced fleet analytics and reporting.
- Add cloud deployment and production monitoring.
- Expand automated integration and end-to-end testing.

## Repository

[GitHub – FleetFlow](https://github.com/bikkannagarisathvika/FleetFlow)
