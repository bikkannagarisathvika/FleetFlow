

# FleetFlow - Fleet and Delivery Management System



## About the Project



FleetFlow is a web application developed using the MERN stack. I built this project to make vehicle and delivery management easier.



The application allows users to manage vehicles, drivers and deliveries from one dashboard. It also provides a live tracking feature where vehicle locations can be viewed on a map.



While developing this project, I worked on frontend development, backend APIs, database connectivity and real-time communication.



## Features



\- User registration and login.

\- Dashboard to view fleet information.

\- Add and manage vehicles.

\- Manage driver details.

\- Create and update deliveries.

\- Assign drivers and vehicles to deliveries.

\- Update delivery status.

\- View vehicle locations on an interactive map.

\- Receive vehicle location updates using Socket.IO.

\- Secure API access using JWT authentication.



## Technologies Used



\*\*Frontend\*\*

\- React.js

\- Vite

\- Axios

\- React Router

\- React Leaflet

\- Socket.IO Client

\- Lucide React



\*\*Backend\*\*

\- Node.js

\- Express.js

\- MongoDB

\- Mongoose

\- JWT

\- bcryptjs

\- Socket.IO



\*\*Tools\*\*

\- Visual Studio Code

\- Git and GitHub

\- Code0 VS Code Extension



## How the Application Works



FleetFlow has three main parts:



1\. \*\*Frontend:\*\* Built with React.js. Users can log in and manage vehicles, drivers and deliveries through the dashboard.

2\. \*\*Backend:\*\* Built with Node.js and Express.js. It handles user requests and application operations through REST APIs.

3\. \*\*Database:\*\* MongoDB is used to store user, vehicle and delivery information.



Socket.IO is used to send vehicle location updates in real time. Leaflet is used to display vehicle locations on the map.



## Project Structure



```text

Frigga/

â”œâ”€â”€ client/

â”‚   â””â”€â”€ src/

â”‚       â”œâ”€â”€ App.jsx

â”‚       â”œâ”€â”€ App.css

â”‚       â”œâ”€â”€ Login.jsx

â”‚       â”œâ”€â”€ index.css

â”‚       â””â”€â”€ main.jsx

â”‚

â”œâ”€â”€ server/

â”‚   â”œâ”€â”€ middleware/

â”‚   â”œâ”€â”€ models/

â”‚   â”œâ”€â”€ routes/

â”‚   â”œâ”€â”€ .env.example

â”‚   â”œâ”€â”€ package.json

â”‚   â””â”€â”€ server.js

â”‚

â”œâ”€â”€ .gitignore

â””â”€â”€ README.md

```



## Installation and Setup



### 1. Clone the repository



Open a terminal and run:



```bash

git clone https://github.com/bikkannagarisathvika/FleetFlow.git

cd FleetFlow

```



### 2. Install backend dependencies



```bash

cd server

npm install

```



### 3. Set up environment variables



Create a `.env` file inside the server folder and add your MongoDB connection string and JWT secret.



Use the following format:



```env

PORT=5000

CLIENT\_URL=http://localhost:5173

MONGODB\_URI=your\_mongodb\_connection\_string

JWT\_SECRET=your\_secret\_key

```



### 4. Run the backend



```bash

npm run dev

```



The backend will run at `http://localhost:5000`.



### 5. Install frontend dependencies



Open another terminal and run:



```bash

cd client

npm install

```



### 6. Run the frontend



```bash

npm run dev

```



Open `http://localhost:5173` in your browser to use the application.



## Testing



I tested the main features of the application, including:



\- User registration and login.

\- MongoDB connection.

\- Creating and viewing vehicles.

\- Creating and updating deliveries.

\- Assigning drivers and vehicles.

\- Checking protected API routes.

\- Updating vehicle locations.

\- Displaying vehicle locations on the map.

\- Building the frontend for production.



## Screenshots and Demo



Screenshots of the dashboard, vehicle management, delivery management and live tracking pages will be included here.



Demo video: To be added.



## Code0 - AI Development Tool



I used the Code0 VS Code Extension during development to get assistance with coding and understanding different parts of the application.



I will document 3-5 actual development activities, including:

\- What I asked Code0 to help with.

\- How I used its suggestions.

\- What I checked and tested myself.

\- What the final result was.



## Limitations and Future Improvements



\- Vehicle coordinates can currently be entered manually for testing. Actual GPS device integration is not implemented.

\- Driver-specific access permissions can be improved.

\- Route optimization can be added in the future.

\- More notification and reporting features can be included.



## Author



Developed as a MERN stack project for the Software Developer Intern practical assessment at Frigga Cloud Labs.




