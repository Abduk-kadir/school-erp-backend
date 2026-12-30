const express = require('express');
const router = express.Router();
const employeeTodoCalendarController = require('../../controllers/employeeTodo/employeeTodoCalendarController');

router.get('/admin/EmployeeTodo/calendar', employeeTodoCalendarController.getEmployeeTodoCalendar);

module.exports = router;
