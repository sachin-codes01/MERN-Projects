const router = require("express").Router();
const ctrl = require("../controller/authController");
const { isAuth } = require("../middleware/auth");
const validate = require("../middleware/validate");
const { limits } = require("../middleware/security");
const { googleLoginBody, emailLoginSendBody, emailLoginVerifyBody, phoneLoginSendBody, phoneLoginVerifyBody, refreshBody, emptyBody } = require("../validators/schemas");

router.post("/google", limits.auth, validate({ body: googleLoginBody }), ctrl.googleLogin);
router.post("/email/send", limits.emailLoginSend, validate({ body: emailLoginSendBody }), ctrl.sendEmailLoginCode);
router.post("/email/verify", limits.emailLoginVerify, validate({ body: emailLoginVerifyBody }), ctrl.verifyEmailLoginCode);
router.post("/phone/send", limits.phoneLoginSend, validate({ body: phoneLoginSendBody }), ctrl.sendPhoneLoginCode);
router.post("/phone/verify", limits.phoneLoginVerify, validate({ body: phoneLoginVerifyBody }), ctrl.verifyPhoneLoginCode);
router.post("/refresh", limits.refresh, validate({ body: refreshBody }), ctrl.refreshToken);
router.post("/logout", isAuth, validate({ body: emptyBody }), ctrl.logout);
router.get("/me", isAuth, ctrl.getMe);

module.exports = router;
