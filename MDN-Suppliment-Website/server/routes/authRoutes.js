const router = require("express").Router();
const ctrl = require("../controller/authController");
const { isAuth } = require("../middleware/auth");
const validate = require("../middleware/validate");
const { limits } = require("../middleware/security");
const { googleLoginBody, signupBody, passwordLoginBody, passwordResetSendBody, passwordResetVerifyBody, phoneLoginVerifyBody, refreshBody, emptyBody } = require("../validators/schemas");

router.post("/google", limits.auth, validate({ body: googleLoginBody }), ctrl.googleLogin);
router.post("/signup/send", limits.signupSend, validate({ body: signupBody }), ctrl.sendSignupCode);
router.post("/signup/verify", limits.signupVerify, validate({ body: phoneLoginVerifyBody }), ctrl.verifySignupCode);
router.post("/password/login", limits.passwordLogin, validate({ body: passwordLoginBody }), ctrl.passwordLogin);
router.post("/password/reset/send", limits.passwordResetSend, validate({ body: passwordResetSendBody }), ctrl.sendPasswordResetCode);
router.post("/password/reset/verify", limits.passwordResetVerify, validate({ body: passwordResetVerifyBody }), ctrl.resetPassword);
router.post("/refresh", limits.refresh, validate({ body: refreshBody }), ctrl.refreshToken);
router.post("/logout", isAuth, validate({ body: emptyBody }), ctrl.logout);
router.get("/me", isAuth, ctrl.getMe);

module.exports = router;
