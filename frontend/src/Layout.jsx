import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import api from "./api";
import {
  IconBox,
  IconDashboard,
  IconHistory,
  IconIn,
  IconLogout,
  IconOut,
  IconSheet,
  IconTruck,
} from "./ui/Icons";

const groups = [
  {
    items: [
      { to: "/", label: "Dashboard", icon: IconDashboard },
      { to: "/products", label: "Products", icon: IconBox, badge: true },
    ],
  },
  {
    title: "Stock movement",
    items: [
      { to: "/purchases", label: "Purchases", icon: IconIn },
      { to: "/sales", label: "Sales", icon: IconOut },
      { to: "/history", label: "History", icon: IconHistory },
    ],
  },
  {
    title: "Manage",
    items: [
      { to: "/suppliers", label: "Suppliers", icon: IconTruck },
      { to: "/import-export", label: "Import / Export", icon: IconSheet },
    ],
  },
];

function readUser() {
  try {
    return JSON.parse(localStorage.getItem("user")) || {};
  } catch {
    return {};
  }
}

export default function Layout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = readUser();
  const [lowCount, setLowCount] = useState(0);

  // Refresh the "needs restocking" count whenever the person moves to another page.
  useEffect(() => {
    let alive = true;
    api
      .get("/dashboard")
      .then((res) => alive && setLowCount(Number(res.data.lowStockItems) || 0))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [location.pathname]);

  function logout() {
    localStorage.clear();
    navigate("/login");
  }

  return (
    <div className="app">
      <aside className="rail">
        <div className="brand">
          <img src="/favicon.svg" width="28" height="28" alt="" />
          CoreInventory
        </div>

        <nav className="nav" aria-label="Main">
          {groups.map((g, i) => (
            <div key={i} style={{ display: "contents" }}>
              {g.title && <div className="nav-group">{g.title}</div>}
              {g.items.map(({ to, label, icon: Icon, badge }) => (
                <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}>
                  <Icon />
                  {label}
                  {badge && lowCount > 0 && (
                    <span className="nav-count" title={`${lowCount} products need restocking`}>
                      {lowCount}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="rail-user">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="rail-user-name">{user.name || "Signed in"}</div>
            <div className="rail-user-role">{user.role}</div>
          </div>
          <button className="icon-btn" onClick={logout} aria-label="Log out" title="Log out">
            <IconLogout />
          </button>
        </div>
      </aside>

      <main className="main">
        <div className="page">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
