const { forminsturction: FormInstruction } = require('../../models');
const { getDataTable } = require('../../helper');

function readInstruction(body = {}) {
  const instruction = body.instruction == null ? '' : String(body.instruction);
  if (!instruction.trim()) return { error: 'Instruction is required.' };
  return { instruction };
}

const formInstructionController = {
  createFormInstruction: async (req, res) => {
    try {
      const parsed = readInstruction(req.body);
      if (parsed.error) {
        return res.status(400).json({ success: false, message: parsed.error });
      }

      const data = await FormInstruction.create({ instruction: parsed.instruction });
      return res.status(201).json({
        success: true,
        message: 'Form instruction created successfully.',
        data,
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  getFormInstructions: async (req, res) => {
    try {
      const result = await getDataTable(
        req,
        FormInstruction,
        ['instruction'],
        {},
        undefined,
        [['id', 'ASC']]
      );

      return res.status(200).json({
        success: true,
        draw: result.draw,
        recordsTotal: result.recordsTotal,
        recordsFiltered: result.recordsFiltered,
        data: result.data,
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  getFormInstructionById: async (req, res) => {
    try {
      const data = await FormInstruction.findByPk(req.params.id);
      if (!data) {
        return res.status(404).json({ success: false, message: 'Form instruction not found.' });
      }
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  updateFormInstruction: async (req, res) => {
    try {
      const record = await FormInstruction.findByPk(req.params.id);
      if (!record) {
        return res.status(404).json({ success: false, message: 'Form instruction not found.' });
      }

      const parsed = readInstruction(req.body);
      if (parsed.error) {
        return res.status(400).json({ success: false, message: parsed.error });
      }

      await record.update({ instruction: parsed.instruction });
      return res.status(200).json({
        success: true,
        message: 'Form instruction updated successfully.',
        data: record,
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  deleteFormInstruction: async (req, res) => {
    try {
      const record = await FormInstruction.findByPk(req.params.id);
      if (!record) {
        return res.status(404).json({ success: false, message: 'Form instruction not found.' });
      }

      await record.destroy();
      return res.status(200).json({
        success: true,
        message: 'Form instruction deleted successfully.',
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: error.message });
    }
  },
};

module.exports = formInstructionController;
