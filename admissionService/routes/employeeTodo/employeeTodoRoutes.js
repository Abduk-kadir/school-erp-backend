const express = require('express');
const router = express.Router();
const employeeTodoController = require('../../controllers/employeeTodo/employeeTodoController');

router.get('/admin/EmployeeTodo/dashboard', employeeTodoController.getEmployeeTodoDashboard);
router.get('/admin/EmployeeTodo/', employeeTodoController.getEmployeeTodos);
router.post('/admin/EmployeeTodo/', employeeTodoController.createEmployeeTodo);
router.put('/admin/EmployeeTodo/:id', employeeTodoController.updateEmployeeTodo);
router.delete('/admin/EmployeeTodo/:id', employeeTodoController.deleteEmployeeTodo);

module.exports = router;
