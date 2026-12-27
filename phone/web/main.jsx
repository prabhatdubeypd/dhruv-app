import "./native.js";
import "./rules.js";
import { createRoot } from "react-dom/client";
import App from "../../web/src/App.jsx";
import "../../web/src/style.css";
import "./phone.css";
createRoot(document.getElementById("root")).render(<App />);
