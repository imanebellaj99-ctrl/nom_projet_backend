
import LoginView from "../views/LoginView.vue";
import ResetPasswordView from "../views/ResetPasswordView.vue";

import AdminDashboard from "../views/AdminDashboard.vue";
import EtudiantDashboard from "../views/EtudiantDashboard.vue";
import EncadrantDashboard from "../views/EncadrantDashboard.vue";



import { createRouter, createWebHistory } from "vue-router";
import HomeView from "../views/HomeView.vue";
import HealthView from "../views/HealthView.vue";
const routes = [
  { path: "/", name: "home", component: HomeView },
  { path: "/health", name: "health", component: HealthView },
  { path: "/login", name: "login", component: LoginView },
  { path: "/reset-password", name: "reset-password", component: ResetPasswordView },
  { path: "/admin", component: AdminDashboard },
  { path: "/etudiant", component: EtudiantDashboard },
  { path: "/encadrant", component: EncadrantDashboard },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
