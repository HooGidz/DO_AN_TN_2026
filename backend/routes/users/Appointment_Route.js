const express = require('express');
const requireUser = require('../../middleware/requireUser');
const {
  createAppointment,
  getAppointmentAvailability,
  getUserAppointments,
  cancelUserAppointment,
} = require('../../controllers/admin/Appointment_Controller');

const router = express.Router();

router.get('/availability', requireUser, getAppointmentAvailability);
router.get('/my', requireUser, getUserAppointments);
router.patch('/:id/cancel', requireUser, cancelUserAppointment);
router.post('/', requireUser, createAppointment);

module.exports = router;
