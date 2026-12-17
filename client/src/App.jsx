
import { useCallback, useEffect, useState, useRef } from "react";
import axios from "axios";
import { io } from "socket.io-client";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
} from "react-leaflet";
import L from "leaflet";

import {
  LayoutDashboard,
  Truck,
  Package,
  MapPin,
  Users,
  Settings,
  Bell,
  Menu,
  RefreshCw,
  Activity,
  CheckCircle,
  Clock,
  AlertCircle,
  Plus,
  Trash2,
  X,
  Mail,
  Phone,
} from "lucide-react";

import Login from "./Login";
import "./App.css";

const API = "http://localhost:5000/api";
const SOCKET_URL = "http://localhost:5000";

const DELIVERY_STATUSES = [
  "Pending",
  "Assigned",
  "Picked Up",
  "In Transit",
  "Delivered",
  "Cancelled",
];

const DRIVER_DELIVERY_TRANSITIONS = {
  Assigned: "Picked Up",
  "Picked Up": "In Transit",
  "In Transit": "Delivered",
};

const emptyVehicleForm = {
  registrationNumber: "",
  vehicleName: "",
  vehicleType: "Truck",
  capacity: "",
  assignedDriver: "",
};

const emptyDeliveryForm = {
  trackingNumber: "",
  customerName: "",
  customerPhone: "",
  pickupAddress: "",
  deliveryAddress: "",
  scheduledDate: "",
  driver: "",
  vehicle: "",
};

const emptyDriverForm = {
  name: "",
  email: "",
  phone: "",
  password: "",
};

const vehicleIcon = L.divIcon({
  className: "",
  html: `<div style="
    width:36px;
    height:36px;
    background:#2563eb;
    border:3px solid white;
    border-radius:50%;
    display:flex;
    align-items:center;
    justify-content:center;
    font-size:19px;
    box-shadow:0 2px 8px rgba(0,0,0,0.3);
  ">🚚</div>`,
  iconSize: [36, 36],
  iconAnchor: [18, 18],
});

function App() {
  // Authentication
  const [authToken, setAuthToken] = useState(
    () => localStorage.getItem("fleetflow_token") || ""
  );

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem("fleetflow_user") || "null"
      );
    } catch {
      return null;
    }
  });
  const [roleVerified, setRoleVerified] = useState(() => !authToken);
  const isAdmin = Boolean(
    authToken && roleVerified && currentUser?.role === "admin"
  );

  // Main application states
  const [vehicles, setVehicles] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [drivers, setDrivers] = useState([]);

  const [loading, setLoading] = useState(() => Boolean(authToken && currentUser));
  const [driverLoading, setDriverLoading] = useState(false);
  const [driverError, setDriverError] = useState("");
  const [driverMessage, setDriverMessage] = useState("");
  const [showDriverForm, setShowDriverForm] = useState(false);
  const [savingDriver, setSavingDriver] = useState(false);
  const [driverForm, setDriverForm] = useState(emptyDriverForm);
  const [error, setError] = useState("");

  const [activePage, setActivePage] = useState("Dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Vehicle states
  const [showVehicleForm, setShowVehicleForm] = useState(false);
  const [vehicleMessage, setVehicleMessage] = useState("");
  const [vehicleError, setVehicleError] = useState("");
  const [savingVehicle, setSavingVehicle] = useState(false);
  const [deletingVehicle, setDeletingVehicle] = useState("");
  const [vehicleForm, setVehicleForm] = useState(emptyVehicleForm);

  const [editingVehicleId, setEditingVehicleId] = useState(null);
  const [updatingVehicle, setUpdatingVehicle] = useState(false);

  // Delivery states
  const [showDeliveryForm, setShowDeliveryForm] = useState(false);
  const [deliveryMessage, setDeliveryMessage] = useState("");
  const [deliveryError, setDeliveryError] = useState("");
  const [savingDelivery, setSavingDelivery] = useState(false);
  const [updatingDelivery, setUpdatingDelivery] = useState("");
  const [deliveryForm, setDeliveryForm] = useState(emptyDeliveryForm);

  // Live tracking states
  const [trackingVehicles, setTrackingVehicles] = useState([]);
  const [socketConnected, setSocketConnected] = useState(false);
  const [trackingError, setTrackingError] = useState("");

  const socketRef = useRef(null);

  const [selectedVehicle, setSelectedVehicle] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [locationMessage, setLocationMessage] = useState("");
  const [sendingLocation, setSendingLocation] = useState(false);

  // Login handler
  const handleLogin = (token, user) => {
    localStorage.setItem("fleetflow_token", token);
    localStorage.setItem("fleetflow_user", JSON.stringify(user));

    setAuthToken(token);
    setCurrentUser(user);
    setRoleVerified(true);
    setLoading(true);
    setActivePage("Dashboard");
  };

  // Logout handler
  const handleLogout = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }

    localStorage.removeItem("fleetflow_token");
    localStorage.removeItem("fleetflow_user");

    setAuthToken("");
    setCurrentUser(null);
    setRoleVerified(false);
    setLoading(false);

    setVehicles([]);
    setDeliveries([]);
    setDrivers([]);
    setDriverForm(emptyDriverForm);
    setShowDriverForm(false);
    setDriverMessage("");
    setDriverError("");
    setTrackingVehicles([]);

    setSocketConnected(false);
    setTrackingError("");

    setActivePage("Dashboard");
    setShowVehicleForm(false);
    setShowDeliveryForm(false);

    setVehicleForm(emptyVehicleForm);
    setDeliveryForm(emptyDeliveryForm);
  }, []);

  const requestFleetData = useCallback(() =>
    Promise.all([
      axios.get(`${API}/vehicles`),
      axios.get(`${API}/deliveries`),
    ]), []);

  // Fetch vehicles and deliveries
  const fetchData = async () => {
    try {
      setError("");

      const [vehicleResponse, deliveryResponse] = await requestFleetData();

      setVehicles(vehicleResponse.data.vehicles || []);
      setDeliveries(deliveryResponse.data.deliveries || []);
    } catch (err) {
      console.error("API error:", err);

      if (err.response?.status === 401) {
        handleLogout();
        return;
      }

      setError(
        "Unable to load data. Please check whether the backend is running."
      );
    } finally {
      setLoading(false);
    }
  };

  // Fetch registered drivers
  const fetchDrivers = async () => {
    try {
      setDriverLoading(true);
      setDriverError("");

      const response = await axios.get(`${API}/users/drivers`);

      setDrivers(response.data.drivers || []);
    } catch (err) {
      console.error("Driver API error:", err);

      if (err.response?.status === 401) {
        handleLogout();
        return;
      }

      setDriverError(
        err.response?.data?.message || "Unable to load drivers."
      );
    } finally {
      setDriverLoading(false);
    }
  };

  const handleDriverInput = (e) => {
    const { name, value } = e.target;

    setDriverForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleAddDriver = async (e) => {
    e.preventDefault();
    setDriverMessage("");
    setDriverError("");

    if (
      !driverForm.name.trim() ||
      !driverForm.email.trim() ||
      !driverForm.password
    ) {
      setDriverError("Name, email, and password are required.");
      return;
    }

    if (driverForm.password.length < 6) {
      setDriverError("Password must be at least 6 characters.");
      return;
    }

    try {
      setSavingDriver(true);
      const response = await axios.post(`${API}/users/register`, {
        name: driverForm.name.trim(),
        email: driverForm.email.trim(),
        phone: driverForm.phone.trim(),
        password: driverForm.password,
      });

      setDriverMessage(
        response.data.message || "Driver account created successfully."
      );
      setDriverForm(emptyDriverForm);
      setShowDriverForm(false);
      await fetchDrivers();
    } catch (err) {
      setDriverError(
        err.response?.data?.message ||
        "Unable to create driver account. Please try again."
      );
    } finally {
      setSavingDriver(false);
    }
  };

  // Configure authentication and load initial data
  useEffect(() => {
    const interceptorId = axios.interceptors.request.use((config) => {
      if (authToken) {
        config.headers.Authorization = `Bearer ${authToken}`;
      }

      return config;
    });

    return () => {
      axios.interceptors.request.eject(interceptorId);
    };
  }, [authToken]);

  useEffect(() => {
    if (!authToken) return;

    let active = true;

    const loadInitialData = async () => {
      try {
        const userResponse = await axios.get(`${API}/users/me`);

        if (!active) return;

        const verifiedUser = userResponse.data.user;
        setCurrentUser(verifiedUser);
        setRoleVerified(true);
        localStorage.setItem("fleetflow_user", JSON.stringify(verifiedUser));

        const [vehicleResponse, deliveryResponse] = await requestFleetData();

        if (!active) return;

        setError("");
        setVehicles(vehicleResponse.data.vehicles || []);
        setDeliveries(deliveryResponse.data.deliveries || []);
      } catch (err) {
        if (!active) return;

        console.error("API error:", err);

        if (err.response?.status === 401) {
          handleLogout();
          return;
        }

        setRoleVerified(false);
        setError(
          "Unable to load data. Please check whether the backend is running."
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadInitialData();

    return () => {
      active = false;
    };
  }, [authToken, handleLogout, requestFleetData]);

  // Socket.IO connection with JWT authentication
  useEffect(() => {
    if (!authToken || !currentUser) return;

    const socket = io(SOCKET_URL, {
      auth: {
        token: authToken,
      },
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setSocketConnected(true);
      setTrackingError("");
      console.log("Connected to FleetFlow live tracking");
    });

    socket.on("disconnect", () => {
      setSocketConnected(false);
    });

    socket.on("vehicles:locations", (data) => {
      setTrackingVehicles(Array.isArray(data) ? data : []);
    });

    socket.on("vehicle:location:updated", (updatedVehicle) => {
      if (!updatedVehicle || !updatedVehicle._id) return;

      setTrackingVehicles((previous) => {
        const exists = previous.some(
          (vehicle) =>
            String(vehicle._id) === String(updatedVehicle._id)
        );

        if (exists) {
          return previous.map((vehicle) =>
            String(vehicle._id) === String(updatedVehicle._id)
              ? { ...vehicle, ...updatedVehicle }
              : vehicle
          );
        }

        return [...previous, updatedVehicle];
      });

      setVehicles((previous) =>
        previous.map((vehicle) =>
          String(vehicle._id) === String(updatedVehicle._id)
            ? { ...vehicle, ...updatedVehicle }
            : vehicle
        )
      );

      setLocationMessage(
        `Location updated for ${updatedVehicle.registrationNumber}.`
      );

      setSendingLocation(false);
    });

    socket.on("vehicle:location:error", (data) => {
      setTrackingError(
        data?.message || "Unable to update vehicle location."
      );

      setLocationMessage("");
      setSendingLocation(false);
    });

    socket.on("connect_error", (err) => {
      setSocketConnected(false);

      setTrackingError(
        "Socket connection failed: " + err.message
      );

      console.error("Socket connection error:", err.message);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [authToken, currentUser]);

  // GPS location update
  const handleLocationUpdate = (e) => {
    e.preventDefault();

    setLocationMessage("");
    setTrackingError("");

    if (!selectedVehicle) {
      setTrackingError("Please select a vehicle.");
      return;
    }

    if (latitude.trim() === "" || longitude.trim() === "") {
      setTrackingError("Please enter both latitude and longitude.");
      return;
    }

    const lat = Number(latitude);
    const lng = Number(longitude);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      setTrackingError("Enter valid latitude and longitude coordinates.");
      return;
    }

    if (!socketRef.current || !socketRef.current.connected) {
      setTrackingError("Socket connection is not available.");
      return;
    }

    setSendingLocation(true);

    socketRef.current.emit("vehicle:location:update", {
      vehicleId: selectedVehicle,
      latitude: lat,
      longitude: lng,
    });

    setLocationMessage("Sending location update...");
  };

  // Vehicles with valid GPS coordinates
  const locatedVehicles = trackingVehicles.filter((vehicle) => {
    const lat = vehicle.currentLocation?.latitude;
    const lng = vehicle.currentLocation?.longitude;

    return (
      lat !== null &&
      lng !== null &&
      lat !== undefined &&
      lng !== undefined &&
      Number.isFinite(Number(lat)) &&
      Number.isFinite(Number(lng)) &&
      Number(lat) >= -90 &&
      Number(lat) <= 90 &&
      Number(lng) >= -180 &&
      Number(lng) <= 180
    );
  });

  // Vehicle form input
  const handleVehicleInput = (e) => {
    const { name, value } = e.target;

    setVehicleForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // Add vehicle
  const handleAddVehicle = async (e) => {
    e.preventDefault();

    setVehicleMessage("");
    setVehicleError("");

    if (
      !vehicleForm.registrationNumber.trim() ||
      !vehicleForm.vehicleName.trim() ||
      !vehicleForm.capacity
    ) {
      setVehicleError("Please fill in all required fields.");
      return;
    }

    if (Number(vehicleForm.capacity) <= 0) {
      setVehicleError("Capacity must be greater than zero.");
      return;
    }

    try {
      setSavingVehicle(true);

      const response = await axios.post(`${API}/vehicles`, {
        registrationNumber: vehicleForm.registrationNumber.trim(),
        vehicleName: vehicleForm.vehicleName.trim(),
        vehicleType: vehicleForm.vehicleType,
        capacity: Number(vehicleForm.capacity),
        assignedDriver: vehicleForm.assignedDriver || null,
      });

      setVehicleMessage(
        response.data.message || "Vehicle added successfully!"
      );

      setVehicleForm(emptyVehicleForm);
      setShowVehicleForm(false);

      await fetchData();
    } catch (err) {
      setVehicleError(
        err.response?.data?.message ||
        "Unable to add vehicle. Please try again."
      );
    } finally {
      setSavingVehicle(false);
    }
  };

  // Edit vehicle
  const handleEditVehicle = (vehicle) => {
    setEditingVehicleId(vehicle._id);

    setVehicleForm({
      registrationNumber: vehicle.registrationNumber || "",
      vehicleName: vehicle.vehicleName || "",
      vehicleType: vehicle.vehicleType || "Truck",
      capacity: vehicle.capacity ?? "",
      assignedDriver: vehicle.assignedDriver?._id || "",
    });

    setVehicleMessage("");
    setVehicleError("");
    setShowVehicleForm(true);
    fetchDrivers();

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Update vehicle
  const handleUpdateVehicle = async (e) => {
    e.preventDefault();

    setVehicleMessage("");
    setVehicleError("");

    if (
      !vehicleForm.registrationNumber.trim() ||
      !vehicleForm.vehicleName.trim() ||
      !vehicleForm.capacity
    ) {
      setVehicleError("Please fill in all required fields.");
      return;
    }

    if (Number(vehicleForm.capacity) <= 0) {
      setVehicleError("Capacity must be greater than zero.");
      return;
    }

    try {
      setUpdatingVehicle(true);

      const response = await axios.put(
        `${API}/vehicles/${editingVehicleId}`,
        {
          registrationNumber: vehicleForm.registrationNumber.trim(),
          vehicleName: vehicleForm.vehicleName.trim(),
          vehicleType: vehicleForm.vehicleType,
          capacity: Number(vehicleForm.capacity),
          assignedDriver: vehicleForm.assignedDriver || null,
        }
      );

      setVehicleMessage(
        response.data.message || "Vehicle updated successfully!"
      );

      setVehicleForm(emptyVehicleForm);
      setEditingVehicleId(null);
      setShowVehicleForm(false);

      await fetchData();
    } catch (err) {
      setVehicleError(
        err.response?.data?.message ||
        "Unable to update vehicle. Please try again."
      );
    } finally {
      setUpdatingVehicle(false);
    }
  };

  // Close vehicle form
  const handleCloseVehicleForm = () => {
    setShowVehicleForm(false);
    setEditingVehicleId(null);
    setVehicleForm(emptyVehicleForm);
    setVehicleError("");
  };

  // Delete vehicle
  const handleDeleteVehicle = async (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this vehicle?"
    );

    if (!confirmed) return;

    setVehicleMessage("");
    setVehicleError("");

    try {
      setDeletingVehicle(id);

      const response = await axios.delete(`${API}/vehicles/${id}`);

      setVehicleMessage(
        response.data.message || "Vehicle deleted successfully!"
      );

      await fetchData();
    } catch (err) {
      setVehicleError(
        err.response?.data?.message ||
        "Unable to delete vehicle. Please try again."
      );
    } finally {
      setDeletingVehicle("");
    }
  };

  // Delivery form input
  const handleDeliveryInput = (e) => {
    const { name, value } = e.target;

    setDeliveryForm((previous) => ({
      ...previous,
      [name]: value,
      ...(name === "driver" ? { vehicle: "" } : {}),
    }));
  };

  // Add delivery
  const handleAddDelivery = async (e) => {
    e.preventDefault();

    setDeliveryMessage("");
    setDeliveryError("");

    if (
      Object.values(deliveryForm).some(
        (value) => !String(value).trim()
      )
    ) {
      setDeliveryError("Please fill in all delivery details.");
      return;
    }

    if (!/^[0-9]{10}$/.test(deliveryForm.customerPhone.trim())) {
      setDeliveryError("Enter a valid 10-digit customer phone number.");
      return;
    }

    if (!deliveryForm.driver || !deliveryForm.vehicle) {
      setDeliveryError("Please select both a driver and a vehicle.");
      return;
    }

    try {
      setSavingDelivery(true);

      const response = await axios.post(`${API}/deliveries`, {
        trackingNumber: deliveryForm.trackingNumber.trim(),
        customerName: deliveryForm.customerName.trim(),
        customerPhone: deliveryForm.customerPhone.trim(),
        pickupAddress: deliveryForm.pickupAddress.trim(),
        deliveryAddress: deliveryForm.deliveryAddress.trim(),
        scheduledDate: new Date(
          deliveryForm.scheduledDate
        ).toISOString(),
        driver: deliveryForm.driver,
        vehicle: deliveryForm.vehicle,
      });

      setDeliveryMessage(
        response.data.message || "Delivery created successfully!"
      );

      setDeliveryForm(emptyDeliveryForm);
      setShowDeliveryForm(false);

      await fetchData();
    } catch (err) {
      setDeliveryError(
        err.response?.data?.message ||
        "Unable to create delivery. Please try again."
      );
    } finally {
      setSavingDelivery(false);
    }
  };

  // Update delivery status
  const handleDeliveryStatus = async (id, status) => {
    setDeliveryMessage("");
    setDeliveryError("");

    try {
      setUpdatingDelivery(id);

      const response = await axios.patch(
        `${API}/deliveries/${id}/status`,
        { status }
      );

      setDeliveryMessage(
        response.data.message ||
        "Delivery status updated successfully!"
      );

      await fetchData();
    } catch (err) {
      setDeliveryError(
        err.response?.data?.message ||
        "Unable to update delivery status."
      );

      await fetchData();
    } finally {
      setUpdatingDelivery("");
    }
  };

  // Dashboard calculations
  const pendingCount = deliveries.filter(
    (item) => item.status === "Pending"
  ).length;

  const transitCount = deliveries.filter(
    (item) => item.status === "In Transit"
  ).length;

  const deliveredCount = deliveries.filter(
    (item) => item.status === "Delivered"
  ).length;

  const menuItems = [
    { name: "Dashboard", icon: LayoutDashboard },
    { name: "Vehicles", icon: Truck },
    { name: "Deliveries", icon: Package },
    { name: "Live Tracking", icon: MapPin },
    { name: "Drivers", icon: Users },
  ].filter((item) => isAdmin || item.name !== "Drivers");

  const stats = [
    {
      title: "Total Vehicles",
      value: vehicles.length,
      icon: Truck,
      color: "blue",
    },
    {
      title: "Total Deliveries",
      value: deliveries.length,
      icon: Package,
      color: "purple",
    },
    {
      title: "In Transit",
      value: transitCount,
      icon: Activity,
      color: "orange",
    },
    {
      title: "Delivered",
      value: deliveredCount,
      icon: CheckCircle,
      color: "green",
    },
  ];

  const formatDate = (date) => {
    if (!date) return "—";

    return new Date(date).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  const getStatusClass = (status) =>
    status?.toLowerCase().replaceAll(" ", "-") || "";

  // Login page
  if (!authToken || !currentUser) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="app-layout">
      <aside className={`sidebar ${sidebarOpen ? "" : "collapsed"}`}>
        <div className="brand">
          <div className="brand-icon">
            <Truck size={25} />
          </div>
          {sidebarOpen && <h2>FleetFlow</h2>}
        </div>

        {sidebarOpen && <p className="menu-label">MAIN MENU</p>}

        <nav>
          {menuItems.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.name}
                className={`nav-item ${
                  activePage === item.name ? "active" : ""
                }`}
                onClick={() => {
                  setActivePage(item.name);
                  if (
                    isAdmin &&
                    ["Drivers", "Vehicles", "Deliveries"].includes(item.name)
                  ) {
                    fetchDrivers();
                  }
                  setVehicleMessage("");
                  setVehicleError("");
                  setDeliveryMessage("");
                  setDeliveryError("");
                }}
                title={item.name}
              >
                <Icon size={20} />
                {sidebarOpen && <span>{item.name}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          {isAdmin && (
            <button
              className="nav-item"
              onClick={() => setActivePage("Settings")}
            >
              <Settings size={20} />
              {sidebarOpen && <span>Settings</span>}
            </button>
          )}

          {sidebarOpen && (
            <div className="profile">
              <div className="avatar">FF</div>
              <div>
                <strong>{currentUser.name || currentUser.email}</strong>
                <small>{currentUser.role || "User"}</small>
              </div>
            </div>
          )}
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="header-left">
            <button
              className="icon-button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              <Menu size={21} />
            </button>

            <div>
              <h1>{activePage}</h1>
              <p>Fleet management / {activePage}</p>
            </div>
          </div>

          <div className="header-actions">
            <button
              className="icon-button"
              onClick={() => {
                fetchData();

                if (
                  isAdmin &&
                  ["Drivers", "Vehicles", "Deliveries"].includes(activePage)
                ) {
                  fetchDrivers();
                }
              }}
              title="Refresh"
            >
              <RefreshCw size={19} />
            </button>

            <button className="icon-button" title="Notifications">
              <Bell size={19} />
            </button>

            <button
              className="refresh-button"
              onClick={handleLogout}
            >
              Logout
            </button>

            <div className="avatar">FF</div>
          </div>
        </header>

        {/* DASHBOARD */}
        {activePage === "Dashboard" && (
          <div className="dashboard">
            <section className="welcome-section">
              <div>
                <h2>Welcome to FleetFlow 👋</h2>
                <p>
                  Monitor your fleet, manage deliveries, and track operations.
                </p>
              </div>

              <button className="refresh-button" onClick={fetchData}>
                <RefreshCw size={16} /> Refresh Data
              </button>
            </section>

            {error && <div className="error-message">{error}</div>}

            <section className="stats-grid">
              {stats.map((stat) => {
                const Icon = stat.icon;

                return (
                  <div className="stat-card" key={stat.title}>
                    <div className={`stat-icon ${stat.color}`}>
                      <Icon size={23} />
                    </div>
                    <div>
                      <p>{stat.title}</p>
                      <h2>{loading ? "..." : stat.value}</h2>
                    </div>
                  </div>
                );
              })}
            </section>

            <section className="content-grid">
              <div className="panel delivery-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Recent Deliveries</h3>
                    <p>Latest delivery activities</p>
                  </div>
                  <Package size={21} />
                </div>

                {loading ? (
                  <p className="empty-state">Loading deliveries...</p>
                ) : deliveries.length === 0 ? (
                  <p className="empty-state">No deliveries available.</p>
                ) : (
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Tracking ID</th>
                          <th>Customer</th>
                          <th>Destination</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {deliveries.slice(0, 6).map((delivery) => (
                          <tr key={delivery._id}>
                            <td className="tracking-id">
                              {delivery.trackingNumber}
                            </td>
                            <td>{delivery.customerName}</td>
                            <td>{delivery.deliveryAddress}</td>
                            <td>
                              <span className={`status ${getStatusClass(delivery.status)}`}>
                                {delivery.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="panel overview-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Delivery Overview</h3>
                    <p>Current delivery status</p>
                  </div>
                  <Activity size={21} />
                </div>

                <div className="overview-item">
                  <span><Clock size={17} /> Pending</span>
                  <strong>{pendingCount}</strong>
                </div>

                <div className="overview-item">
                  <span><Activity size={17} /> In Transit</span>
                  <strong>{transitCount}</strong>
                </div>

                <div className="overview-item">
                  <span><CheckCircle size={17} /> Delivered</span>
                  <strong>{deliveredCount}</strong>
                </div>

                <div className="overview-item">
                  <span><AlertCircle size={17} /> Other</span>
                  <strong>
                    {deliveries.filter(
                      (item) =>
                        !["Pending", "In Transit", "Delivered"].includes(item.status)
                    ).length}
                  </strong>
                </div>
              </div>
            </section>

            <section className="panel vehicle-panel">
              <div className="panel-heading">
                <div>
                  <h3>Fleet Vehicles</h3>
                  <p>
                    {isAdmin
                      ? "Vehicles registered in the system"
                      : "Vehicles assigned to you"}
                  </p>
                </div>
                <Truck size={21} />
              </div>

              {loading ? (
                <p className="empty-state">Loading vehicles...</p>
              ) : vehicles.length === 0 ? (
                <p className="empty-state">No vehicles registered.</p>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Registration</th>
                        <th>Vehicle Name</th>
                        <th>Type</th>
                        <th>Capacity</th>
                        {isAdmin && <th>Assigned Driver</th>}
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vehicles.map((vehicle) => (
                        <tr key={vehicle._id}>
                          <td className="tracking-id">{vehicle.registrationNumber}</td>
                          <td>{vehicle.vehicleName}</td>
                          <td>{vehicle.vehicleType}</td>
                          <td>{vehicle.capacity}</td>
                          {isAdmin && (
                            <td>{vehicle.assignedDriver?.name || "Not Assigned"}</td>
                          )}
                          <td>
                            <span className={`status ${getStatusClass(vehicle.status)}`}>
                              {vehicle.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* VEHICLES */}
        {activePage === "Vehicles" && (
          <div className="dashboard">
            <section className="welcome-section">
              <div>
                <h2>{isAdmin ? "Vehicle Management" : "Your Vehicles"}</h2>
                <p>
                  {isAdmin
                    ? "Register, view and manage your fleet vehicles."
                    : "View vehicles assigned to you and your active deliveries."}
                </p>
              </div>

              {isAdmin && (
                <button
                  className="refresh-button"
                  onClick={() => {
                    if (showVehicleForm) {
                      handleCloseVehicleForm();
                    } else {
                      setEditingVehicleId(null);
                      setVehicleForm(emptyVehicleForm);
                      setShowVehicleForm(true);
                      fetchDrivers();
                    }

                    setVehicleMessage("");
                    setVehicleError("");
                  }}
                >
                  {showVehicleForm ? <X size={17} /> : <Plus size={17} />}
                  {showVehicleForm ? "Close Form" : "Add Vehicle"}
                </button>
              )}
            </section>

            {vehicleMessage && <div className="success-message">{vehicleMessage}</div>}
            {vehicleError && <div className="error-message">{vehicleError}</div>}

            {isAdmin && showVehicleForm && (
              <section className="panel vehicle-form-panel">
                <div className="panel-heading">
                  <div>
                    <h3>{editingVehicleId ? "Edit Vehicle" : "Add New Vehicle"}</h3>
                    <p>
                      {editingVehicleId
                        ? "Update vehicle details or change its assigned driver."
                        : "Enter the vehicle details below."}
                    </p>
                  </div>
                  <Truck size={22} />
                </div>

                <form
                  onSubmit={
                    editingVehicleId
                      ? handleUpdateVehicle
                      : handleAddVehicle
                  }
                  className="vehicle-form"
                >
                  <div className="form-group">
                    <label htmlFor="registrationNumber">Registration Number</label>
                    <input
                      id="registrationNumber"
                      name="registrationNumber"
                      type="text"
                      placeholder="Example: TS09AB1234"
                      value={vehicleForm.registrationNumber}
                      onChange={handleVehicleInput}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="vehicleName">Vehicle Name</label>
                    <input
                      id="vehicleName"
                      name="vehicleName"
                      type="text"
                      placeholder="Example: Tata Ace"
                      value={vehicleForm.vehicleName}
                      onChange={handleVehicleInput}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="vehicleType">Vehicle Type</label>
                    <select
                      id="vehicleType"
                      name="vehicleType"
                      value={vehicleForm.vehicleType}
                      onChange={handleVehicleInput}
                    >
                      <option value="Car">Car</option>
                      <option value="Van">Van</option>
                      <option value="Truck">Truck</option>
                      <option value="Bike">Bike</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="capacity">Capacity</label>
                    <input
                      id="capacity"
                      name="capacity"
                      type="number"
                      min="1"
                      placeholder="Enter capacity"
                      value={vehicleForm.capacity}
                      onChange={handleVehicleInput}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="assignedDriver">Assign Driver</label>
                    <select
                      id="assignedDriver"
                      name="assignedDriver"
                      value={vehicleForm.assignedDriver}
                      onChange={handleVehicleInput}
                    >
                      <option value="">No Driver Assigned</option>

                      {drivers.map((driver) => (
                        <option key={driver._id} value={driver._id}>
                          {driver.name} - {driver.email}
                        </option>
                      ))}
                    </select>

                    {driverLoading && (
                      <small>Loading registered drivers...</small>
                    )}

                    {driverError && (
                      <small className="error-message">{driverError}</small>
                    )}
                  </div>

                  <button
                    className="refresh-button submit-vehicle-button"
                    type="submit"
                    disabled={savingVehicle || updatingVehicle}
                  >
                    <Plus size={17} />
                    {editingVehicleId
                      ? updatingVehicle
                        ? "Updating..."
                        : "Update Vehicle"
                      : savingVehicle
                        ? "Saving..."
                        : "Save Vehicle"}
                  </button>

                  {editingVehicleId && (
                    <button
                      className="refresh-button"
                      type="button"
                      onClick={handleCloseVehicleForm}
                    >
                      Cancel Edit
                    </button>
                  )}
                </form>
              </section>
            )}

            <section className="panel vehicle-panel">
              <div className="panel-heading">
                <div>
                  <h3>{isAdmin ? "Registered Vehicles" : "Assigned Vehicles"}</h3>
                  <p>
                    {isAdmin
                      ? `${vehicles.length} vehicle(s) registered in your fleet.`
                      : `${vehicles.length} vehicle(s) assigned to you or your active deliveries.`}
                  </p>
                </div>
                <Truck size={22} />
              </div>

              {loading ? (
                <p className="empty-state">Loading vehicles...</p>
              ) : vehicles.length === 0 ? (
                <p className="empty-state">No vehicles registered.</p>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Registration</th>
                        <th>Vehicle Name</th>
                        <th>Type</th>
                        <th>Capacity</th>
                        {isAdmin && <th>Assigned Driver</th>}
                        <th>Status</th>
                        {isAdmin && <th>Action</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {vehicles.map((vehicle) => (
                        <tr key={vehicle._id}>
                          <td className="tracking-id">{vehicle.registrationNumber}</td>
                          <td>{vehicle.vehicleName}</td>
                          <td>{vehicle.vehicleType}</td>
                          <td>{vehicle.capacity}</td>
                          {isAdmin && (
                            <td>{vehicle.assignedDriver?.name || "Not Assigned"}</td>
                          )}
                          <td>
                            <span className={`status ${getStatusClass(vehicle.status)}`}>
                              {vehicle.status}
                            </span>
                          </td>
                          {isAdmin && (
                            <td>
                              <div className="vehicle-actions">
                                <button
                                  className="refresh-button"
                                  title="Edit vehicle and assign driver"
                                  onClick={() => handleEditVehicle(vehicle)}
                                >
                                  Edit
                                </button>

                                <button
                                  className="delete-button"
                                  title="Delete vehicle"
                                  onClick={() => handleDeleteVehicle(vehicle._id)}
                                  disabled={deletingVehicle === vehicle._id}
                                >
                                  <Trash2 size={17} />
                                  {deletingVehicle === vehicle._id ? "Deleting..." : "Delete"}
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* DELIVERIES */}
        {activePage === "Deliveries" && (
          <div className="dashboard">
            <section className="welcome-section">
              <div>
                <h2>Delivery Management</h2>
                <p>Create deliveries, assign drivers and vehicles, and update delivery progress.</p>
              </div>

              {isAdmin && (
                <button
                  className="refresh-button"
                  onClick={() => {
                    setShowDeliveryForm(!showDeliveryForm);
                    setDeliveryMessage("");
                    setDeliveryError("");

                    if (!showDeliveryForm) {
                      fetchDrivers();
                      fetchData();
                    }
                  }}
                >
                  {showDeliveryForm ? <X size={17} /> : <Plus size={17} />}
                  {showDeliveryForm ? "Close Form" : "Create Delivery"}
                </button>
              )}
            </section>

            {deliveryMessage && <div className="success-message">{deliveryMessage}</div>}
            {deliveryError && <div className="error-message">{deliveryError}</div>}

            {isAdmin && showDeliveryForm && (
              <section className="panel vehicle-form-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Create New Delivery</h3>
                    <p>Enter customer details and assign an available driver and vehicle.</p>
                  </div>
                  <Package size={22} />
                </div>

                <form onSubmit={handleAddDelivery} className="vehicle-form">
                  <div className="form-group">
                    <label htmlFor="trackingNumber">Tracking Number</label>
                    <input
                      id="trackingNumber"
                      name="trackingNumber"
                      type="text"
                      placeholder="Example: FF1006"
                      value={deliveryForm.trackingNumber}
                      onChange={handleDeliveryInput}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="customerName">Customer Name</label>
                    <input
                      id="customerName"
                      name="customerName"
                      type="text"
                      placeholder="Enter customer name"
                      value={deliveryForm.customerName}
                      onChange={handleDeliveryInput}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="customerPhone">Customer Phone</label>
                    <input
                      id="customerPhone"
                      name="customerPhone"
                      type="tel"
                      maxLength="10"
                      placeholder="10-digit phone number"
                      value={deliveryForm.customerPhone}
                      onChange={handleDeliveryInput}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="scheduledDate">Scheduled Date</label>
                    <input
                      id="scheduledDate"
                      name="scheduledDate"
                      type="datetime-local"
                      value={deliveryForm.scheduledDate}
                      onChange={handleDeliveryInput}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="pickupAddress">Pickup Address</label>
                    <input
                      id="pickupAddress"
                      name="pickupAddress"
                      type="text"
                      placeholder="Enter pickup address"
                      value={deliveryForm.pickupAddress}
                      onChange={handleDeliveryInput}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="deliveryAddress">Delivery Address</label>
                    <input
                      id="deliveryAddress"
                      name="deliveryAddress"
                      type="text"
                      placeholder="Enter delivery address"
                      value={deliveryForm.deliveryAddress}
                      onChange={handleDeliveryInput}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="deliveryDriver">Select Driver</label>

                    <select
                      id="deliveryDriver"
                      name="driver"
                      value={deliveryForm.driver}
                      onChange={handleDeliveryInput}
                      required
                    >
                      <option value="">Choose a driver</option>

                      {drivers.map((driver) => (
                        <option key={driver._id} value={driver._id}>
                          {driver.name} - {driver.email}
                        </option>
                      ))}
                    </select>

                    {driverLoading && (
                      <small>Loading registered drivers...</small>
                    )}

                    {driverError && (
                      <small className="error-message">{driverError}</small>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="deliveryVehicle">Select Vehicle</label>

                    <select
                      id="deliveryVehicle"
                      name="vehicle"
                      value={deliveryForm.vehicle}
                      onChange={handleDeliveryInput}
                      required
                    >
                      <option value="">Choose an available vehicle</option>

                      {vehicles
                        .filter((vehicle) => {
                          const assignedDriverId =
                            vehicle.assignedDriver?._id ?? vehicle.assignedDriver;

                          return (
                            vehicle.status === "Available" &&
                            (!assignedDriverId ||
                              String(assignedDriverId) === deliveryForm.driver)
                          );
                        })
                        .map((vehicle) => (
                          <option key={vehicle._id} value={vehicle._id}>
                            {vehicle.vehicleName} - {vehicle.registrationNumber}
                          </option>
                        ))}
                    </select>
                  </div>

                  <button
                    className="refresh-button submit-vehicle-button"
                    type="submit"
                    disabled={savingDelivery || driverLoading}
                  >
                    <Plus size={17} />
                    {savingDelivery ? "Creating..." : "Create Delivery"}
                  </button>
                </form>
              </section>
            )}

            <section className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon purple"><Package size={23} /></div>
                <div><p>Total Deliveries</p><h2>{loading ? "..." : deliveries.length}</h2></div>
              </div>

              <div className="stat-card">
                <div className="stat-icon orange"><Clock size={23} /></div>
                <div><p>Pending</p><h2>{pendingCount}</h2></div>
              </div>

              <div className="stat-card">
                <div className="stat-icon blue"><Activity size={23} /></div>
                <div><p>In Transit</p><h2>{transitCount}</h2></div>
              </div>

              <div className="stat-card">
                <div className="stat-icon green"><CheckCircle size={23} /></div>
                <div><p>Delivered</p><h2>{deliveredCount}</h2></div>
              </div>
            </section>

            <section className="panel vehicle-panel">
              <div className="panel-heading">
                <div>
                  <h3>{isAdmin ? "All Deliveries" : "Your Deliveries"}</h3>
                  <p>{deliveries.length} delivery record(s) found.</p>
                </div>
                <Package size={22} />
              </div>

              {loading ? (
                <p className="empty-state">Loading deliveries...</p>
              ) : deliveries.length === 0 ? (
                <p className="empty-state">
                  {isAdmin
                    ? "No deliveries found. Click Add Delivery to create one."
                    : "No deliveries are currently assigned to you."}
                </p>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Tracking ID</th>
                        <th>Customer</th>
                        <th>Phone</th>
                        <th>Pickup</th>
                        <th>Destination</th>
                        <th>Driver</th>
                        <th>Vehicle</th>
                        <th>Scheduled Date</th>
                        <th>Status</th>
                        <th>Update Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      {deliveries.map((delivery) => (
                        <tr key={delivery._id}>
                          <td className="tracking-id">{delivery.trackingNumber}</td>
                          <td>{delivery.customerName}</td>
                          <td>{delivery.customerPhone}</td>
                          <td>{delivery.pickupAddress}</td>
                          <td>{delivery.deliveryAddress}</td>
                          <td>{delivery.driver?.name || "Not Assigned"}</td>
                          <td>
                            {delivery.vehicle
                              ? `${delivery.vehicle.vehicleName} (${delivery.vehicle.registrationNumber})`
                              : "Not Assigned"}
                          </td>
                          <td>{formatDate(delivery.scheduledDate)}</td>
                          <td>
                            <span className={`status ${getStatusClass(delivery.status)}`}>
                              {delivery.status}
                            </span>
                          </td>
                          <td>
                            <select
                              className="status-select"
                              value={delivery.status}
                              disabled={updatingDelivery === delivery._id}
                              onChange={(e) =>
                                handleDeliveryStatus(delivery._id, e.target.value)
                              }
                              aria-label={`Update status for ${delivery.trackingNumber}`}
                            >
                              {(isAdmin
                                ? DELIVERY_STATUSES
                                : [
                                    delivery.status,
                                    DRIVER_DELIVERY_TRANSITIONS[delivery.status],
                                  ].filter(Boolean)
                              ).map((status) => (
                                <option key={status} value={status}>
                                  {status}
                                </option>
                              ))}
                            </select>

                            {updatingDelivery === delivery._id && (
                              <small className="updating-label">Updating...</small>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* LIVE TRACKING */}
        {activePage === "Live Tracking" && (
          <div className="dashboard">
            <section className="welcome-section">
              <div>
                <h2>Live Vehicle Tracking</h2>
                <p>Monitor vehicle locations received from the tracking server.</p>
              </div>

              <button className="refresh-button" onClick={fetchData}>
                <RefreshCw size={16} /> Refresh
              </button>
            </section>

            <section className="panel">
              <div className="tracking-connection">
                <span className={`tracking-dot ${socketConnected ? "" : "offline"}`} />
                {socketConnected
                  ? "Connected to live tracking server"
                  : "Disconnected from live tracking server"}
              </div>

              {trackingError && <div className="error-message">{trackingError}</div>}
              {locationMessage && <div className="success-message">{locationMessage}</div>}

              <div className="panel vehicle-form-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Update Vehicle GPS Location</h3>
                    <p>Enter test coordinates to update the vehicle on the map.</p>
                  </div>
                  <MapPin size={22} />
                </div>

                <form className="vehicle-form" onSubmit={handleLocationUpdate}>
                  <div className="form-group">
                    <label htmlFor="selectedVehicle">Select Vehicle</label>
                    <select
                      id="selectedVehicle"
                      value={selectedVehicle}
                      onChange={(e) => setSelectedVehicle(e.target.value)}
                      required
                    >
                      <option value="">Choose a vehicle</option>

                      {vehicles.map((vehicle) => (
                        <option key={vehicle._id} value={vehicle._id}>
                          {vehicle.vehicleName} - {vehicle.registrationNumber}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="latitude">Latitude</label>
                    <input
                      id="latitude"
                      type="number"
                      step="any"
                      min="-90"
                      max="90"
                      placeholder="Example: 17.3850"
                      value={latitude}
                      onChange={(e) => setLatitude(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="longitude">Longitude</label>
                    <input
                      id="longitude"
                      type="number"
                      step="any"
                      min="-180"
                      max="180"
                      placeholder="Example: 78.4867"
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value)}
                      required
                    />
                  </div>

                  <button
                    className="refresh-button submit-vehicle-button"
                    type="submit"
                    disabled={!socketConnected || sendingLocation}
                  >
                    <MapPin size={17} />
                    {sendingLocation ? "Updating..." : "Update Location"}
                  </button>
                </form>

                <p className="empty-state">
                  Test coordinates are not actual vehicle GPS data.
                </p>
              </div>

              <div className="tracking-layout">
                <div className="tracking-map-panel">
                  <h3>Vehicle Map</h3>

                  <MapContainer
                    center={[20.5937, 78.9629]}
                    zoom={5}
                    scrollWheelZoom={true}
                    className="tracking-map"
                  >
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />

                    {locatedVehicles.map((vehicle) => (
                      <Marker
                        key={vehicle._id}
                        position={[
                          Number(vehicle.currentLocation.latitude),
                          Number(vehicle.currentLocation.longitude),
                        ]}
                        icon={vehicleIcon}
                      >
                        <Popup>
                          <strong>{vehicle.vehicleName}</strong>
                          <br />
                          Registration: {vehicle.registrationNumber}
                          <br />
                          Latitude: {vehicle.currentLocation.latitude}
                          <br />
                          Longitude: {vehicle.currentLocation.longitude}
                        </Popup>
                      </Marker>
                    ))}
                  </MapContainer>
                </div>

                <div className="tracking-list-panel">
                  <h3>Fleet Locations</h3>
                  <p>{locatedVehicles.length} vehicle(s) with GPS coordinates</p>

                  {trackingVehicles.length === 0 ? (
                    <div className="tracking-empty">
                      No vehicle location data received yet.
                    </div>
                  ) : (
                    <div className="tracking-list">
                      {trackingVehicles.map((vehicle) => {
                        const hasLocation = locatedVehicles.some(
                          (item) => String(item._id) === String(vehicle._id)
                        );

                        return (
                          <div className="tracking-vehicle" key={vehicle._id}>
                            <strong>
                              <Truck size={16} /> {vehicle.vehicleName || "Vehicle"}
                            </strong>

                            <small>{vehicle.registrationNumber}</small>

                            {hasLocation ? (
                              <>
                                <small>Latitude: {vehicle.currentLocation.latitude}</small>
                                <small>Longitude: {vehicle.currentLocation.longitude}</small>
                                <span className="status delivered">Location available</span>
                              </>
                            ) : (
                              <span className="status pending">GPS location not available</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* DRIVERS */}
        {isAdmin && activePage === "Drivers" && (
          <div className="dashboard">
            <section className="welcome-section">
              <div>
                <h2>Driver Management</h2>
                <p>View registered drivers and their contact information.</p>
              </div>

              <button
                className="refresh-button"
                onClick={() => {
                  if (showDriverForm) {
                    setShowDriverForm(false);
                    setDriverForm(emptyDriverForm);
                  } else {
                    setShowDriverForm(true);
                  }
                  setDriverMessage("");
                  setDriverError("");
                }}
              >
                {showDriverForm ? <X size={17} /> : <Plus size={17} />}
                {showDriverForm ? "Cancel" : "Add Driver"}
              </button>

              <button
                className="refresh-button"
                onClick={fetchDrivers}
                disabled={driverLoading}
              >
                <RefreshCw size={16} />
                {driverLoading ? "Refreshing..." : "Refresh Drivers"}
              </button>
            </section>

            {driverMessage && (
              <div className="success-message">{driverMessage}</div>
            )}

            {showDriverForm && (
              <section className="panel vehicle-form-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Create Driver Account</h3>
                    <p>
                      Enter the driver&apos;s details and set an initial password.
                    </p>
                  </div>
                  <Users size={22} />
                </div>

                <form onSubmit={handleAddDriver} className="vehicle-form">
                  <div className="form-group">
                    <label htmlFor="newDriverName">Full Name</label>
                    <input
                      id="newDriverName"
                      name="name"
                      type="text"
                      value={driverForm.name}
                      onChange={handleDriverInput}
                      autoComplete="name"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="newDriverEmail">Email Address</label>
                    <input
                      id="newDriverEmail"
                      name="email"
                      type="email"
                      value={driverForm.email}
                      onChange={handleDriverInput}
                      autoComplete="email"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="newDriverPhone">Phone Number</label>
                    <input
                      id="newDriverPhone"
                      name="phone"
                      type="tel"
                      value={driverForm.phone}
                      onChange={handleDriverInput}
                      autoComplete="tel"
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="newDriverPassword">Initial Password</label>
                    <input
                      id="newDriverPassword"
                      name="password"
                      type="password"
                      value={driverForm.password}
                      onChange={handleDriverInput}
                      autoComplete="new-password"
                      minLength={6}
                      required
                    />
                  </div>

                  <button
                    className="refresh-button submit-vehicle-button"
                    type="submit"
                    disabled={savingDriver}
                  >
                    <Plus size={17} />
                    {savingDriver ? "Creating..." : "Create Driver"}
                  </button>
                </form>
              </section>
            )}

            <section className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon blue">
                  <Users size={23} />
                </div>
                <div>
                  <p>Registered Drivers</p>
                  <h2>{driverLoading ? "..." : drivers.length}</h2>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon green">
                  <CheckCircle size={23} />
                </div>
                <div>
                  <p>Active Drivers</p>
                  <h2>{driverLoading ? "..." : drivers.length}</h2>
                </div>
              </div>
            </section>

            {driverError && (
              <div className="error-message">{driverError}</div>
            )}

            <section className="panel vehicle-panel">
              <div className="panel-heading">
                <div>
                  <h3>Registered Drivers</h3>
                  <p>
                    {drivers.length} driver(s) registered in your system.
                  </p>
                </div>
                <Users size={22} />
              </div>

              {driverLoading ? (
                <p className="empty-state">Loading drivers...</p>
              ) : driverError ? (
                <p className="empty-state">
                  Unable to display driver records.
                </p>
              ) : drivers.length === 0 ? (
                <div className="tracking-empty">
                  <Users size={30} />
                  <p>No registered drivers found.</p>
                  <small>
                    Register a user with the driver role to display them here.
                  </small>
                </div>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Driver Name</th>
                        <th>Email Address</th>
                        <th>Phone Number</th>
                        <th>Role</th>
                        <th>Registration Date</th>
                      </tr>
                    </thead>

                    <tbody>
                      {drivers.map((driver) => (
                        <tr key={driver._id}>
                          <td><strong>{driver.name}</strong></td>
                          <td><Mail size={15} /> {driver.email}</td>
                          <td><Phone size={15} /> {driver.phone || "Not provided"}</td>
                          <td>
                            <span className="status delivered">{driver.role}</span>
                          </td>
                          <td>{formatDate(driver.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* SETTINGS */}
        {activePage === "Settings" && (
          <div className="page-placeholder">
            <div className="placeholder-icon">
              <Settings size={35} />
            </div>

            <h2>Settings</h2>
            <p>This section will be developed in the next steps.</p>

            <button
              className="refresh-button"
              onClick={() => setActivePage("Dashboard")}
            >
              Back to Dashboard
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
