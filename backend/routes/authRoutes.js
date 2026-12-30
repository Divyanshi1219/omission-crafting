const express = require("express");
const router = express.Router();
const { signUserToken } = require("../middleware/auth");

// POST /api/auth/session - Issue a signed JWT for the active user/profile (web & mobile)
router.post("/session", (req, res) => {
  try {
    const { id, name, email, role, department } = req.body || {};
    if (!id && !email) {
      return res.status(400).json({
        success: false,
        message: "Profile id or email is required to establish a session.",
      });
    }

    const user = {
      id: id || email,
      name: name || "Omission User",
      email: email || "",
      role: role || "Member",
      department: department || "",
    };

    const token = signUserToken(user);
    return res.json({
      success: true,
      token,
      user,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

module.exports = router;
